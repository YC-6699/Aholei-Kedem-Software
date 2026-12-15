//! The tool "מודל בית המקדש": a 3D model of the Temple, one self-contained page (HTML with the model,
//! three.js and its own controls), published APART from the program, so a new version of the model reaches
//! the user at once, without a new version of the program.
//!
//! It is not installed with the program: only when the user turns the tool on is it downloaded, into
//! `<data>/mikdash`. The manifest (`app.json` → `mikdashManifest`) says what the newest version is:
//! `{version, date?, notes?, file: {url, sha256, size}}`. `mikdash_check` reads it and, when the file
//! differs from the one installed, downloads it in the background (packget's download, checked by sha256
//! before it is used); the installed version is recorded in `installed.json` only then, so a broken
//! download never replaces a model that works. Every version gets a file name of its own
//! (`model-<sha256 head>.html`): the window then never shows an older copy from its cache, and the file
//! the window may still read is never overwritten; the older files are removed afterwards.

use crate::packget;
use anyhow::{anyhow, Result};
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

/// Where the newest version is announced (empty = none published).
pub const MANIFEST: &str = env!("OK_MIKDASH_MANIFEST");

pub fn root(data_dir: &Path) -> PathBuf {
    data_dir.join("mikdash")
}

fn installed_path(data_dir: &Path) -> PathBuf {
    root(data_dir).join("installed.json")
}

fn installed(data_dir: &Path) -> Option<Value> {
    let v: Value = serde_json::from_str(&std::fs::read_to_string(installed_path(data_dir)).ok()?).ok()?;
    let f = root(data_dir).join(v.get("name")?.as_str()?);
    f.is_file().then(|| {
        let mut v = v;
        v["path"] = json!(f.to_string_lossy());
        v
    })
}

/// The download under way (one at a time): its job and the manifest it installs.
struct Pending {
    job: u64,
    manifest: Value,
    name: String,
}
static PENDING: Mutex<Option<Pending>> = Mutex::new(None);
/// The last check that failed: said beside the model until one succeeds.
static LAST_ERROR: Mutex<Option<String>> = Mutex::new(None);

pub fn call(data_dir: &Path, cmd: &str, a: &Value) -> Result<Value> {
    Ok(match cmd {
        "mikdash_status" => status(data_dir)?,
        "mikdash_check" => check(data_dir, a)?,
        "mikdash_remove" => {
            if let Some(p) = PENDING.lock().take() {
                let _ = packget::stop(&json!({ "job": p.job }));
            }
            // only the program's own folder of the tool
            let _ = std::fs::remove_dir_all(root(data_dir));
            *LAST_ERROR.lock() = None;
            Value::Null
        }
        _ => return Err(anyhow!("פקודה לא מוכרת: {cmd}")),
    })
}

/// `{installed: {version, date, notes, path, size} | null, busy: {done, total} | null, error, manifest}`.
/// A download that ended is finished here: recorded as installed (or its error kept).
fn status(data_dir: &Path) -> Result<Value> {
    let mut busy = Value::Null;
    let mut g = PENDING.lock();
    if let Some(p) = g.as_ref() {
        let st = packget::status(&json!({ "job": p.job }))?;
        match st["state"].as_str().unwrap_or("") {
            "running" => busy = json!({ "done": st["done"], "total": st["total"] }),
            "ok" => {
                let p = g.take().unwrap();
                finish(data_dir, &p)?;
            }
            _ => {
                let p = g.take().unwrap();
                *LAST_ERROR.lock() = st["error"].as_str().map(str::to_string).or_else(|| Some("ההורדה נעצרה".into()));
                let _ = std::fs::remove_file(root(data_dir).join(&p.name));
            }
        }
    }
    drop(g);
    Ok(json!({ "installed": installed(data_dir), "busy": busy, "error": *LAST_ERROR.lock(), "manifest": MANIFEST }))
}

fn finish(data_dir: &Path, p: &Pending) -> Result<()> {
    let m = &p.manifest;
    let f = &m["file"];
    let rec = json!({ "name": p.name, "version": m["version"], "date": m["date"], "notes": m["notes"], "sha256": f["sha256"], "size": f["size"] });
    let tmp = installed_path(data_dir).with_extension("json.part");
    std::fs::write(&tmp, serde_json::to_vec_pretty(&rec)?)?;
    std::fs::rename(&tmp, installed_path(data_dir))?;
    *LAST_ERROR.lock() = None;
    // the older versions' files
    if let Ok(rd) = std::fs::read_dir(root(data_dir)) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n.starts_with("model-") && n != p.name {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
    Ok(())
}

/// Reads the manifest (`{url?}`: another one, for tests) and downloads the model when the installed one is
/// not the newest. → `{latest: version, update: bool, busy}`.
fn check(data_dir: &Path, a: &Value) -> Result<Value> {
    if PENDING.lock().is_some() {
        return status(data_dir);
    }
    let url = a.get("url").and_then(|v| v.as_str()).filter(|u| !u.is_empty()).unwrap_or(MANIFEST);
    if url.is_empty() {
        return Err(anyhow!("המודל עוד לא פורסם"));
    }
    let m = match packget::get_json(&json!({ "url": url })) {
        Ok(m) => m,
        Err(e) => {
            *LAST_ERROR.lock() = Some(format!("{e:#}"));
            return Err(e);
        }
    };
    let f = &m["file"];
    let sha = f["sha256"].as_str().ok_or_else(|| anyhow!("קובץ העדכונים של המודל אינו תקין"))?.to_lowercase();
    let file_url = f["url"].as_str().ok_or_else(|| anyhow!("קובץ העדכונים של המודל אינו תקין"))?;
    let have = installed(data_dir);
    if have.as_ref().and_then(|h| h["sha256"].as_str()).map(|s| s.eq_ignore_ascii_case(&sha)).unwrap_or(false) {
        *LAST_ERROR.lock() = None;
        let mut st = status(data_dir)?;
        st["update"] = json!(false);
        st["latest"] = m["version"].clone();
        return Ok(st);
    }
    let name = format!("model-{}.html", &sha[..sha.len().min(12)]);
    let out = root(data_dir).join(&name);
    let _ = std::fs::remove_file(&out);
    let job = packget::start(&json!({ "url": file_url, "sha256": sha, "size": f["size"], "out": out.to_string_lossy() }))?["job"].as_u64().unwrap_or(0);
    *PENDING.lock() = Some(Pending { job, manifest: m.clone(), name });
    let mut st = status(data_dir)?;
    st["update"] = json!(true);
    st["latest"] = m["version"].clone();
    Ok(st)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sha2::{Digest, Sha256};
    use std::io::{Read, Write};

    /// A tiny local web server answering every request with the bytes given for its path.
    fn serve(files: Vec<(&'static str, Vec<u8>)>) -> u16 {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for s in l.incoming().flatten() {
                let mut s = s;
                let mut buf = [0u8; 4096];
                let n = s.read(&mut buf).unwrap_or(0);
                let req = String::from_utf8_lossy(&buf[..n]).to_string();
                let path = req.split_whitespace().nth(1).unwrap_or("").to_string();
                let body = files.iter().find(|f| f.0 == path).map(|f| f.1.clone());
                let _ = match body {
                    Some(b) => {
                        let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", b.len());
                        s.write_all(&b)
                    }
                    None => write!(s, "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"),
                };
            }
        });
        port
    }

    fn wait(dir: &Path) -> Value {
        for _ in 0..200 {
            let st = status(dir).unwrap();
            if st["busy"].is_null() {
                return st;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        panic!("the download did not end");
    }

    #[test]
    fn installs_updates_and_keeps_a_good_model() {
        let d = tempfile::tempdir().unwrap();
        let v1 = b"<html>model 1</html>".to_vec();
        let v2 = b"<html>model 2</html>".to_vec();
        let sha = |b: &[u8]| Sha256::digest(b).iter().map(|x| format!("{x:02x}")).collect::<String>();
        let m = |v: u32, file: &str, s: &str, n: usize| serde_json::to_vec(&json!({ "version": v, "file": { "url": file, "sha256": s, "size": n } })).unwrap();
        let port = serve(vec![("/v1.html", v1.clone()), ("/v2.html", v2.clone())]);
        // the manifests point at the server just started
        let base = format!("http://127.0.0.1:{port}");
        let port2 = serve(vec![
            ("/m1.json", m(1, &format!("{base}/v1.html"), &sha(&v1), v1.len())),
            ("/m2.json", m(2, &format!("{base}/v2.html"), &sha(&v2), v2.len())),
            ("/bad.json", m(3, &format!("{base}/v1.html"), &sha(b"other"), v1.len())),
        ]);
        let man = |n: &str| json!({ "url": format!("http://127.0.0.1:{port2}/{n}") });

        assert!(status(d.path()).unwrap()["installed"].is_null());
        let r = check(d.path(), &man("m1.json")).unwrap();
        assert_eq!(r["update"], true);
        let st = wait(d.path());
        assert_eq!(st["installed"]["version"], 1);
        let p1 = st["installed"]["path"].as_str().unwrap().to_string();
        assert_eq!(std::fs::read(&p1).unwrap(), v1);

        // the same version again: nothing to download
        let r = check(d.path(), &man("m1.json")).unwrap();
        assert_eq!(r["update"], false);

        // a broken download keeps the model that works
        check(d.path(), &man("bad.json")).unwrap();
        let st = wait(d.path());
        assert_eq!(st["installed"]["version"], 1);
        assert!(st["error"].as_str().unwrap().contains("פגום"));
        assert!(Path::new(&p1).is_file());

        // a new version: a file of its own, the old one removed
        check(d.path(), &man("m2.json")).unwrap();
        let st = wait(d.path());
        assert_eq!(st["installed"]["version"], 2);
        assert!(st["error"].is_null());
        let p2 = st["installed"]["path"].as_str().unwrap().to_string();
        assert_ne!(p1, p2);
        assert_eq!(std::fs::read(&p2).unwrap(), v2);
        assert!(!Path::new(&p1).exists());

        call(d.path(), "mikdash_remove", &json!({})).unwrap();
        assert!(!root(d.path()).exists());
    }
}
