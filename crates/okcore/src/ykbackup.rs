//! The lesson tool's own files (`<data>/yk/user`) in the program's backups, and a whole copy of them in a
//! folder the user chooses.
//!
//! A backup of the settings (`backup.rs`) is a small JSON text, and the tool's files are not: corrected
//! masechtot, explanations, translations, and hundreds of MB of pictures and videos. So a backup holds only
//! a list, `{files: {rel: key}}`, and the files themselves are kept once, by key, in `<data>/backups/yk`:
//! - a text file (a masechet, explanations, translations, the places): key = the sha256 of its bytes, kept
//!   as a copy — a file that did not change costs nothing in the next backup;
//! - a picture, a video, a model: key = `m-` + sha256 of (name, size, time), kept as a hard link (no second
//!   copy on the disk; such a file is never rewritten in place, only replaced), or a copy where the disk
//!   has no hard links.
//!
//! Kept files no backup lists any more are removed at the next snapshot (`gc`).
//!
//! A settings file the user saves to carry elsewhere holds the text files themselves (`inline`); pictures,
//! videos and models go with `yk_export`, a whole copy in a NEW folder inside the one the user chose, in
//! the form `yk_import` reads.
use crate::contract::{Nothing, Untyped};
use anyhow::{bail, Context, Result};
use parking_lot::Mutex;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::yk::{forget_segments, root, user_path};

/// Folders whose files are text (kept by content) and folders of big files (kept by link).
const TEXT: &[&str] = &["text", "notes", "trans"];
const BIG: &[&str] = &["media", "models"];

fn store(data: &Path) -> PathBuf {
    data.join("backups").join("yk")
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn key_ok(k: &str) -> bool {
    let h = k.strip_prefix("m-").unwrap_or(k);
    h.len() == 64 && h.chars().all(|c| c.is_ascii_hexdigit())
}

/// The tool's files: (path, rel, big).
fn files(data: &Path) -> Vec<(PathBuf, String, bool)> {
    let user = root(data).join("user");
    let mut v = Vec::new();
    for (subs, big) in [(TEXT, false), (BIG, true)] {
        for sub in subs {
            for e in walkdir::WalkDir::new(user.join(sub)).into_iter().flatten().filter(|e| e.file_type().is_file()) {
                let name = e.file_name().to_string_lossy();
                if name.ends_with(".part") {
                    continue;
                }
                if let Ok(r) = e.path().strip_prefix(&user) {
                    v.push((e.path().to_path_buf(), format!("user/{}", r.to_string_lossy().replace('\\', "/")), big));
                }
            }
        }
    }
    if user.join("state.json").is_file() {
        v.push((user.join("state.json"), "user/state.json".to_string(), false));
    }
    v.sort_by(|a, b| a.1.cmp(&b.1));
    v
}

fn big_key(p: &Path, rel: &str) -> Result<String> {
    let m = std::fs::metadata(p)?;
    let t = m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis()).unwrap_or(0);
    Ok(format!("m-{}", hex(&Sha256::digest(format!("{rel}\n{}\n{t}", m.len()).as_bytes()))))
}

fn copy_in(src: &Path, dst: &Path) -> Result<()> {
    let tmp = dst.with_extension("part");
    std::fs::copy(src, &tmp)?;
    if std::fs::rename(&tmp, dst).is_err() {
        std::fs::copy(&tmp, dst)?;
        let _ = std::fs::remove_file(&tmp);
    }
    Ok(())
}

fn write_in(bytes: &[u8], dst: &Path) -> Result<()> {
    let tmp = dst.with_extension("part");
    std::fs::write(&tmp, bytes)?;
    if std::fs::rename(&tmp, dst).is_err() {
        std::fs::copy(&tmp, dst)?;
        let _ = std::fs::remove_file(&tmp);
    }
    Ok(())
}

/// Keeps what the tool holds now. `inline`: the text files themselves (for a file the user carries away),
/// with no kept copies; else the list of keys, the files kept in `<data>/backups/yk`.
/// → `{files: {rel: key}}` or `{inline: {rel: text}, big: n}`; `null` when the tool holds nothing.
pub fn snapshot(data: &Path, inline: bool) -> Result<Value> {
    let all = files(data);
    if all.is_empty() {
        return Ok(Value::Null);
    }
    if inline {
        let mut m = Map::new();
        for (p, rel, big) in &all {
            if !*big {
                if let Ok(t) = std::fs::read_to_string(p) {
                    m.insert(rel.clone(), Value::String(t));
                }
            }
        }
        return Ok(json!({ "inline": m, "big": all.iter().filter(|f| f.2).count() }));
    }
    let st = store(data);
    std::fs::create_dir_all(&st)?;
    let mut m = Map::new();
    for (p, rel, big) in &all {
        let key = if *big {
            let k = big_key(p, rel)?;
            let dst = st.join(&k);
            if !dst.exists() && std::fs::hard_link(p, &dst).is_err() {
                copy_in(p, &dst)?;
            }
            k
        } else {
            let bytes = std::fs::read(p)?;
            let k = hex(&Sha256::digest(&bytes));
            let dst = st.join(&k);
            if !dst.exists() {
                write_in(&bytes, &dst)?;
            }
            k
        };
        m.insert(rel.clone(), Value::String(key));
    }
    let keep: HashSet<String> = m.values().filter_map(|v| v.as_str().map(String::from)).collect();
    gc(data, &keep, Duration::from_secs(600));
    Ok(json!({ "files": m }))
}

/// Removes the kept files that neither `keep` nor any backup in `<data>/backups` lists, once they are older
/// than `spare` (a snapshot whose backup is being written this moment is not listed anywhere yet).
fn gc(data: &Path, keep: &HashSet<String>, spare: Duration) {
    let mut used = keep.clone();
    let dir = data.join("backups");
    let Ok(rd) = std::fs::read_dir(&dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        if p.extension().and_then(|x| x.to_str()) != Some("json") {
            continue;
        }
        // a backup that cannot be read: nothing is removed this time
        let Ok(t) = std::fs::read_to_string(&p) else { return };
        let Ok(v) = serde_json::from_str::<Value>(&t) else { return };
        if let Some(f) = v.pointer("/extra/yk/files").and_then(|f| f.as_object()) {
            used.extend(f.values().filter_map(|k| k.as_str().map(String::from)));
        }
    }
    let Ok(rd) = std::fs::read_dir(store(data)) else { return };
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if used.contains(&name) {
            continue;
        }
        let old = e.metadata().ok().and_then(|m| m.modified().ok()).and_then(|t| SystemTime::now().duration_since(t).ok()).is_none_or(|d| d >= spare);
        if old && (key_ok(&name) || name.ends_with(".part")) {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

fn same_bytes(p: &Path, bytes: &[u8]) -> bool {
    std::fs::metadata(p).map(|m| m.len() == bytes.len() as u64).unwrap_or(false) && std::fs::read(p).map(|b| b == bytes).unwrap_or(false)
}

/// Puts a backup's files back: `{files: {rel: key}}` (from the kept files) or `{inline: {rel: text}}`.
/// The text files become exactly the backup's (a masechet's file the backup does not have is removed: the
/// window keeps a backup of the present state first); pictures, videos and models are only added back,
/// never removed. → `{put, removed, missing: [rel]}`.
pub fn restore(data: &Path, a: &Backup) -> Result<Value> {
    let a = &a.0;
    let st = store(data);
    let (mut put, mut removed, mut missing) = (0u32, 0u32, Vec::<String>::new());
    let mut listed: HashSet<String> = HashSet::new();
    let text_rel = |rel: &str| rel == "user/state.json" || TEXT.iter().any(|d| rel.starts_with(&format!("user/{d}/")));
    let big_rel = |rel: &str| BIG.iter().any(|d| rel.starts_with(&format!("user/{d}/")));
    if let Some(m) = a.get("inline").and_then(|v| v.as_object()) {
        for (rel, t) in m {
            let (Some(t), true) = (t.as_str(), text_rel(rel)) else { continue };
            let dst = user_path(data, rel)?;
            listed.insert(rel.clone());
            if !same_bytes(&dst, t.as_bytes()) {
                if let Some(d) = dst.parent() {
                    std::fs::create_dir_all(d)?;
                }
                write_in(t.as_bytes(), &dst)?;
                forget_segments(rel);
                put += 1;
            }
        }
    } else if let Some(m) = a.get("files").and_then(|v| v.as_object()) {
        for (rel, k) in m {
            let Some(k) = k.as_str().filter(|k| key_ok(k)) else { continue };
            let big = big_rel(rel);
            if !big && !text_rel(rel) {
                continue;
            }
            let dst = user_path(data, rel)?;
            let src = st.join(k);
            listed.insert(rel.clone());
            if !src.is_file() {
                if !dst.is_file() {
                    missing.push(rel.clone());
                }
                continue;
            }
            let same = if big {
                // a file of this name with this size is this file (other bytes get another name when added)
                matches!((std::fs::metadata(&dst), std::fs::metadata(&src)), (Ok(x), Ok(y)) if x.len() == y.len())
            } else {
                std::fs::read(&src).map(|b| same_bytes(&dst, &b)).unwrap_or(false)
            };
            if same {
                continue;
            }
            if let Some(d) = dst.parent() {
                std::fs::create_dir_all(d)?;
            }
            if !(big && !dst.exists() && std::fs::hard_link(&src, &dst).is_ok()) {
                copy_in(&src, &dst).with_context(|| format!("לא ניתן לשחזר את {rel}"))?;
            }
            forget_segments(rel);
            put += 1;
        }
    } else {
        bail!("אין בגיבוי נתונים של הכלי");
    }
    for (p, rel, big) in files(data) {
        if !big && !listed.contains(&rel) && std::fs::remove_file(&p).is_ok() {
            forget_segments(&rel);
            removed += 1;
        }
    }
    Ok(json!({ "put": put, "removed": removed, "missing": missing }))
}

// ------------------------------------------------------------------------------------------
// a whole copy in a folder of the user's
// ------------------------------------------------------------------------------------------

#[derive(Default, Clone)]
struct ExportState {
    running: bool,
    done: bool,
    files: u64,
    total: u64,
    bytes: u64,
    out: String,
    error: Option<String>,
}

fn export_state() -> &'static Mutex<ExportState> {
    static S: OnceLock<Mutex<ExportState>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(ExportState::default()))
}

/// `{dir, name}` → `{ok, total, out}`: copies everything the tool holds into a NEW folder `<dir>/<name>`
/// (`<name> (2)`… when there is one already; nothing of the user's is ever written over), as `user/…`, the
/// form `yk_import` reads. In the background (`yk_export_status`).
pub fn export_start(data: &Path, a: &ExportArgs) -> Result<Value> {
    let dir = PathBuf::from(&a.dir);
    let name = a.name.as_deref().unwrap_or("yk");
    if name.is_empty() || name.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|']) || name.starts_with('.') {
        bail!("שם תיקייה לא תקין");
    }
    if !dir.is_dir() {
        bail!("התיקייה לא נמצאה");
    }
    let all = files(data);
    if all.is_empty() {
        bail!("אין עדיין נתונים בכלי");
    }
    {
        let mut st = export_state().lock();
        if st.running {
            bail!("העתקה כבר פועלת");
        }
        *st = ExportState { running: true, total: all.len() as u64, ..Default::default() };
    }
    let mut out = dir.join(name);
    let mut n = 2;
    while out.exists() {
        out = dir.join(format!("{name} ({n})"));
        n += 1;
    }
    if let Err(e) = std::fs::create_dir(&out) {
        export_state().lock().running = false;
        return Err(e).context("לא ניתן ליצור תיקייה במקום שנבחר");
    }
    let total = all.len();
    let shown = out.to_string_lossy().to_string();
    export_state().lock().out = shown.clone();
    std::thread::Builder::new().name("yk-export".into()).spawn(move || {
        crate::platform::background_thread();
        let r = (|| -> Result<()> {
            for (src, rel, _) in &all {
                let dst = out.join(rel);
                if let Some(d) = dst.parent() {
                    std::fs::create_dir_all(d)?;
                }
                let n = std::fs::copy(src, &dst).with_context(|| format!("לא ניתן להעתיק את {rel}"))?;
                let mut st = export_state().lock();
                st.files += 1;
                st.bytes += n;
            }
            Ok(())
        })();
        let mut st = export_state().lock();
        st.running = false;
        st.done = true;
        st.error = r.err().map(|e| format!("{e:#}"));
    })?;
    Ok(json!({ "ok": true, "total": total, "out": shown }))
}

pub fn export_status() -> Value {
    let st = export_state().lock().clone();
    json!({ "running": st.running, "done": st.done, "files": st.files, "total": st.total, "bytes": st.bytes, "out": st.out, "error": st.error })
}

// ---- the commands (`contract::TABLE` names each)

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "YkBackupArgs"))]
pub(crate) struct BackupArgs {
    /// the text files themselves, for a settings file the user carries away
    #[cfg_attr(test, ts(optional = nullable))]
    inline: Option<bool>,
}

/// What `yk_backup` gave, as a backup kept it: the user's data, read as they are (a value of another kind in
/// it is left out, never a mistake).
#[derive(Deserialize)]
#[serde(transparent)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "YkBackup", type = "{ files?: { [rel: string]: string } | null, inline?: { [rel: string]: string } | null, big?: number | null }"))]
pub struct Backup(pub Value);

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "YkExportArgs"))]
pub struct ExportArgs {
    /// the folder the user chose, and the name of the new folder made inside it
    dir: String,
    #[cfg_attr(test, ts(optional = nullable))]
    name: Option<String>,
}

pub(crate) fn yk_backup(data: &Path, a: BackupArgs) -> Result<Untyped> {
    snapshot(data, a.inline.unwrap_or(false)).map(Untyped)
}
pub(crate) fn yk_restore(data: &Path, a: Backup) -> Result<Untyped> {
    restore(data, &a).map(Untyped)
}
pub(crate) fn yk_export(data: &Path, a: ExportArgs) -> Result<Untyped> {
    export_start(data, &a).map(Untyped)
}
pub(crate) fn yk_export_status(_: &Path, _: Nothing) -> Result<Untyped> {
    Ok(Untyped(export_status()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::{args, run};
    use crate::yk::{yk_read, yk_write, yk_write_b64};

    fn put(d: &Path, rel: &str, text: &str) {
        run(yk_write, d, &json!({ "rel": rel, "text": text })).unwrap();
    }
    fn get(d: &Path, rel: &str) -> Value {
        run(yk_read, d, &json!({ "rel": rel })).unwrap()
    }

    #[test]
    fn a_backup_brings_the_tools_files_back() {
        let t = tempfile::tempdir().unwrap();
        let d = t.path();
        assert_eq!(snapshot(d, false).unwrap(), Value::Null);
        put(d, "user/notes/36.json", "{\"a\":1}");
        put(d, "user/state.json", "{}");
        let pic = run(yk_write_b64, d, &json!({ "rel": "user/media/a.png", "b64": "QUJD" })).unwrap();
        assert_eq!(pic, "user/media/a.png");
        let s1 = snapshot(d, false).unwrap();
        assert_eq!(s1["files"].as_object().unwrap().len(), 3);
        // nothing changed: the same keys, no new kept files
        let kept = || std::fs::read_dir(store(d)).unwrap().count();
        let n = kept();
        assert_eq!(snapshot(d, false).unwrap(), s1);
        assert_eq!(kept(), n);
        // the work goes on: an explanation changed, a translation added, the picture lost
        put(d, "user/notes/36.json", "{\"a\":2}");
        put(d, "user/trans/36.json", "{}");
        std::fs::remove_file(user_path(d, "user/media/a.png").unwrap()).unwrap();
        let r = restore(d, &Backup(s1.clone())).unwrap();
        assert_eq!((r["put"].as_u64(), r["removed"].as_u64()), (Some(2), Some(1)));
        assert_eq!(get(d, "user/notes/36.json"), "{\"a\":1}");
        assert_eq!(get(d, "user/trans/36.json"), Value::Null);
        assert_eq!(std::fs::read(user_path(d, "user/media/a.png").unwrap()).unwrap(), b"ABC");
        // names outside the tool's folder are refused
        assert!(restore(d, &Backup(json!({ "inline": { "user/notes/../../x": "1" } }))).is_err());
        assert!(restore(d, &Backup(json!({}))).is_err());
    }

    #[test]
    fn a_settings_file_carries_the_text_files() {
        let (a, b) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        put(a.path(), "user/text/36.html", "<p>א</p>");
        put(a.path(), "user/notes/36.json", "{}");
        run(yk_write_b64, a.path(), &json!({ "rel": "user/media/a.png", "b64": "QUJD" })).unwrap();
        let s = snapshot(a.path(), true).unwrap();
        assert_eq!(s["big"], 1);
        assert!(!store(a.path()).exists());
        put(b.path(), "user/notes/01.json", "{}");
        let r = restore(b.path(), &Backup(s.clone())).unwrap();
        assert_eq!((r["put"].as_u64(), r["removed"].as_u64()), (Some(2), Some(1)));
        assert_eq!(get(b.path(), "user/text/36.html"), "<p>א</p>");
    }

    #[test]
    fn kept_files_no_backup_lists_are_removed() {
        let t = tempfile::tempdir().unwrap();
        let d = t.path();
        put(d, "user/notes/36.json", "1");
        let s1 = snapshot(d, false).unwrap();
        let k1 = s1["files"]["user/notes/36.json"].as_str().unwrap().to_string();
        // this backup was saved, as the window saves it
        std::fs::write(d.join("backups").join("hand-1.json"), json!({ "extra": { "yk": s1 } }).to_string()).unwrap();
        put(d, "user/notes/36.json", "2");
        let s2 = snapshot(d, false).unwrap();
        let k2 = s2["files"]["user/notes/36.json"].as_str().unwrap().to_string();
        put(d, "user/notes/36.json", "3");
        let s3 = snapshot(d, false).unwrap();
        let keep: HashSet<String> = s3["files"].as_object().unwrap().values().map(|v| v.as_str().unwrap().to_string()).collect();
        gc(d, &keep, Duration::ZERO);
        assert!(store(d).join(&k1).is_file(), "a saved backup's file stays");
        assert!(!store(d).join(&k2).exists(), "a file of a backup that was never saved goes");
        assert!(keep.iter().all(|k| store(d).join(k).is_file()));
    }

    #[test]
    fn a_whole_copy_goes_into_a_new_folder() {
        let (t, out) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let d = t.path();
        put(d, "user/notes/36.json", "{}");
        run(yk_write_b64, d, &json!({ "rel": "user/media/a.png", "b64": "QUJD" })).unwrap();
        std::fs::create_dir(out.path().join("גיבוי")).unwrap();
        let r = export_start(d, &args(json!({ "dir": out.path(), "name": "גיבוי" }))).unwrap();
        for _ in 0..200 {
            if export_status()["done"] == true {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        let st = export_status();
        assert_eq!((st["error"].clone(), st["files"].as_u64()), (Value::Null, Some(2)));
        let o = PathBuf::from(r["out"].as_str().unwrap());
        assert!(o.ends_with("גיבוי (2)"));
        assert_eq!(std::fs::read(o.join("user/media/a.png")).unwrap(), b"ABC");
        assert!(export_start(d, &args(json!({ "dir": out.path(), "name": "../x" }))).is_err());
    }
}
