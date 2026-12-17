//! Backups of the reader's settings, kept by the program in `<data>/backups`.
//!
//! The window sends the backup as text (JSON it made itself); the engine only keeps it, lists the backups
//! and gives one back. Automatic backups (one a day, and one before every import or reset) are pruned to
//! the newest `KEEP_AUTO`; backups the user made by hand are kept until the user deletes them.
use anyhow::{bail, Context, Result};
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// How many automatic backups are kept.
pub const KEEP_AUTO: usize = 30;

fn dir(data: &Path) -> PathBuf {
    data.join("backups")
}

fn now_ms() -> u128 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
}

/// A backup's file name, checked: only names this module made (no folders, no other files).
fn checked(name: &str) -> Result<&str> {
    let ok = (name.starts_with("auto-") || name.starts_with("hand-")) && name.ends_with(".json") && name.len() < 80 && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.');
    if !ok {
        bail!("שם גיבוי לא תקין");
    }
    Ok(name)
}

/// A backup that was kept: its file's name and when it was made (ms).
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "BackupSaved"))]
pub struct Saved {
    pub name: String,
    pub time: u64,
}

/// Keeps a backup. `auto`: made by the program itself (pruned). `note`: a short description kept beside it.
pub fn save(data: &Path, text: &str, auto: bool, note: &str) -> Result<Saved> {
    serde_json::from_str::<Value>(text).context("הגיבוי אינו JSON תקין")?;
    let d = dir(data);
    std::fs::create_dir_all(&d)?;
    let mut t = now_ms();
    let kind = if auto { "auto" } else { "hand" };
    let mut name = format!("{kind}-{t}.json");
    while d.join(&name).exists() {
        t += 1;
        name = format!("{kind}-{t}.json");
    }
    // written beside, then renamed, so a backup is never half written
    let tmp = d.join(format!("{name}.part"));
    std::fs::write(&tmp, text)?;
    std::fs::rename(&tmp, d.join(&name))?;
    if !note.is_empty() {
        std::fs::write(d.join(format!("{name}.note")), note)?;
    }
    if auto {
        prune(&d)?;
    }
    Ok(Saved { name, time: t as u64 })
}

fn prune(d: &Path) -> Result<()> {
    let mut autos: Vec<String> = std::fs::read_dir(d)?.flatten().filter_map(|e| e.file_name().into_string().ok()).filter(|n| n.starts_with("auto-") && n.ends_with(".json")).collect();
    autos.sort_by_key(|n| stamp(n));
    while autos.len() > KEEP_AUTO {
        let n = autos.remove(0);
        let _ = std::fs::remove_file(d.join(&n));
        let _ = std::fs::remove_file(d.join(format!("{n}.note")));
    }
    Ok(())
}

fn stamp(name: &str) -> u64 {
    name.trim_end_matches(".json").rsplit('-').next().and_then(|s| s.parse().ok()).unwrap_or(0)
}

/// One of the kept backups.
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Backup {
    pub name: String,
    /// when it was made (ms)
    pub time: u64,
    pub size: u64,
    /// made by the program itself, not by the user's button
    pub auto: bool,
    pub note: String,
}

/// The text of a backup, or of a settings file.
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "SettingsText"))]
pub struct Text {
    pub text: String,
}

/// The backups, newest first.
pub fn list(data: &Path) -> Result<Vec<Backup>> {
    let d = dir(data);
    let mut out = vec![];
    if let Ok(rd) = std::fs::read_dir(&d) {
        for e in rd.flatten() {
            let Ok(name) = e.file_name().into_string() else { continue };
            if checked(&name).is_err() {
                continue;
            }
            let size = e.metadata().map(|m| m.len()).unwrap_or(0);
            let note = std::fs::read_to_string(d.join(format!("{name}.note"))).unwrap_or_default();
            out.push(Backup { time: stamp(&name), size, auto: name.starts_with("auto-"), note, name });
        }
    }
    out.sort_by_key(|b| std::cmp::Reverse(b.time));
    Ok(out)
}

/// One backup's text.
pub fn read(data: &Path, name: &str) -> Result<Text> {
    let p = dir(data).join(checked(name)?);
    Ok(Text { text: std::fs::read_to_string(&p).context("הגיבוי לא נמצא")? })
}

/// Deletes one backup (only the program's own files in `<data>/backups`).
pub fn remove(data: &Path, name: &str) -> Result<bool> {
    let d = dir(data);
    let n = checked(name)?;
    let _ = std::fs::remove_file(d.join(format!("{n}.note")));
    std::fs::remove_file(d.join(n)).context("הגיבוי לא נמצא")?;
    Ok(true)
}

/// Reads a settings file the user chose (for importing): at most 50 MB, text only.
pub fn read_file(path: &str) -> Result<Text> {
    let m = std::fs::metadata(path).context("הקובץ לא נמצא")?;
    if m.len() > 50 << 20 {
        bail!("הקובץ גדול מדי לקובץ הגדרות");
    }
    let bytes = std::fs::read(path)?;
    let text = String::from_utf8(bytes).context("הקובץ אינו קובץ טקסט")?;
    Ok(Text { text: text.trim_start_matches('\u{feff}').to_string() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_lists_reads_and_prunes() {
        let t = tempfile::tempdir().unwrap();
        let a = save(t.path(), r#"{"a":1}"#, false, "לפני שינוי").unwrap();
        assert!(save(t.path(), "not json", false, "").is_err());
        for _ in 0..(KEEP_AUTO + 5) {
            save(t.path(), r#"{"b":2}"#, true, "").unwrap();
        }
        let l = list(t.path()).unwrap();
        assert_eq!(l.iter().filter(|v| v.auto).count(), KEEP_AUTO);
        let hand: Vec<_> = l.iter().filter(|v| !v.auto).collect();
        assert_eq!(hand.len(), 1);
        assert_eq!(hand[0].note, "לפני שינוי");
        let name = a.name.as_str();
        assert_eq!(read(t.path(), name).unwrap().text, r#"{"a":1}"#);
        assert!(read(t.path(), "../x.json").is_err());
        assert!(read(t.path(), "auto-1/../../x.json").is_err());
        remove(t.path(), name).unwrap();
        assert!(read(t.path(), name).is_err());
        // newest first
        let l = list(t.path()).unwrap();
        let ts: Vec<u64> = l.iter().map(|v| v.time).collect();
        assert!(ts.windows(2).all(|w| w[0] >= w[1]));
    }

    #[test]
    fn reads_a_chosen_file() {
        let t = tempfile::tempdir().unwrap();
        let p = t.path().join("s.json");
        std::fs::write(&p, "\u{feff}{\"x\":1}").unwrap();
        assert_eq!(read_file(p.to_str().unwrap()).unwrap().text, "{\"x\":1}");
    }
}
