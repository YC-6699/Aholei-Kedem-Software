//! Downloading book packs and their updates from the internet.
//!
//! A pack's `update_url` points to a manifest (JSON). A download runs in the background and is
//! watched by its job number; the file is checked against its sha256 before it is put in place,
//! so a broken or partial download never replaces a pack. Private packs come from GitHub release
//! assets and need the subscriber's token (`Authorization: Bearer …`).

use crate::{okpack, platform};
use anyhow::{anyhow, bail, Result};
use parking_lot::Mutex;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Duration;

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder().timeout_connect(Some(Duration::from_secs(20))).timeout_recv_response(Some(Duration::from_secs(60))).http_status_as_error(false).build().into()
}

fn request(url: &str, token: Option<&str>, accept: &str) -> Result<ureq::http::Response<ureq::Body>> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        bail!("כתובת לא תקינה: {url}");
    }
    let mut r = agent().get(url).header("Accept", accept).header("User-Agent", concat!("ohalei-kedem/", env!("CARGO_PKG_VERSION")));
    if let Some(t) = token.filter(|t| !t.trim().is_empty()) {
        r = r.header("Authorization", &format!("Bearer {}", t.trim()));
    }
    let res = r.call().map_err(|e| anyhow!("אין חיבור לאינטרנט, או שהשרת לא ענה ({e})"))?;
    match res.status().as_u16() {
        200..=299 => Ok(res),
        401 | 403 => bail!("אין הרשאה להוריד את הקובץ (מפתח הגישה חסר או אינו תקף)"),
        404 => bail!("הקובץ לא נמצא בשרת"),
        s => bail!("השרת החזיר שגיאה {s}"),
    }
}

/// A manifest or any small JSON file. `{url, token?}`
pub fn get_json(a: &Value) -> Result<Value> {
    let url = a.get("url").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסרה כתובת"))?;
    let token = a.get("token").and_then(|v| v.as_str());
    // a file in a GitHub repository (…/contents/…): the API sends the file itself only when asked for "raw";
    // a release asset (…/releases/assets/…) comes as bytes
    let accept = if url.contains("api.github.com") && url.contains("/contents/") {
        "application/vnd.github.raw"
    } else if url.contains("api.github.com") {
        "application/octet-stream"
    } else {
        "application/json"
    };
    let mut res = request(url, token, accept)?;
    let text = res.body_mut().with_config().limit(16 * 1024 * 1024).read_to_string()?;
    Ok(serde_json::from_str(&text).map_err(|_| anyhow!("התשובה מהשרת אינה קובץ עדכונים תקין"))?)
}

struct Job {
    done: AtomicU64,
    total: AtomicU64,
    stop: AtomicBool,
    /// running | ok | error | stopped
    state: Mutex<(String, Option<String>)>,
    out: PathBuf,
}

fn jobs() -> &'static Mutex<HashMap<u64, Arc<Job>>> {
    static J: OnceLock<Mutex<HashMap<u64, Arc<Job>>>> = OnceLock::new();
    J.get_or_init(|| Mutex::new(HashMap::new()))
}
static NEXT: AtomicU64 = AtomicU64::new(1);

/// Starts a download in the background. `{url, sha256, size?, out, token?, swap?}`: the file goes to
/// `out` only when its sha256 is right; with `swap` it replaces the pack there (an update).
pub fn start(a: &Value) -> Result<Value> {
    let s = |k: &str| a.get(k).and_then(|v| v.as_str()).map(str::to_string);
    let url = s("url").ok_or_else(|| anyhow!("חסרה כתובת"))?;
    let sha = s("sha256").ok_or_else(|| anyhow!("חסרה חתימת הקובץ (sha256)"))?.to_lowercase();
    let out = PathBuf::from(s("out").ok_or_else(|| anyhow!("חסר מקום לשמירה"))?);
    let token = s("token");
    let swap = a.get("swap").and_then(|v| v.as_bool()).unwrap_or(false);
    let job = Arc::new(Job { done: 0.into(), total: a.get("size").and_then(|v| v.as_u64()).unwrap_or(0).into(), stop: false.into(), state: Mutex::new(("running".into(), None)), out: out.clone() });
    let id = NEXT.fetch_add(1, Ordering::SeqCst);
    jobs().lock().insert(id, job.clone());
    std::thread::Builder::new().name("pack-download".into()).spawn(move || {
        platform::background_thread();
        let r = download(&job, &url, token.as_deref(), &sha, &out, swap);
        let mut st = job.state.lock();
        *st = match r {
            Ok(()) => ("ok".into(), None),
            Err(_) if job.stop.load(Ordering::SeqCst) => ("stopped".into(), None),
            Err(e) => ("error".into(), Some(format!("{e:#}"))),
        };
    })?;
    Ok(json!({ "job": id }))
}

fn download(job: &Job, url: &str, token: Option<&str>, sha: &str, out: &Path, swap: bool) -> Result<()> {
    if let Some(d) = out.parent() {
        std::fs::create_dir_all(d)?;
    }
    let part = out.with_extension(format!("{}.part", out.extension().and_then(|e| e.to_str()).unwrap_or("")));
    let r = (|| -> Result<()> {
        let mut res = request(url, token, "application/octet-stream")?;
        if let Some(n) = res.headers().get("content-length").and_then(|v| v.to_str().ok()).and_then(|v| v.parse::<u64>().ok()) {
            job.total.store(n, Ordering::Relaxed);
        }
        let mut body = res.body_mut().with_config().limit(u64::MAX).reader();
        let mut f = std::fs::File::create(&part)?;
        let mut h = Sha256::new();
        let mut buf = vec![0u8; 256 * 1024];
        loop {
            if job.stop.load(Ordering::SeqCst) {
                bail!("stopped");
            }
            let n = body.read(&mut buf)?;
            if n == 0 {
                break;
            }
            h.update(&buf[..n]);
            f.write_all(&buf[..n])?;
            job.done.fetch_add(n as u64, Ordering::Relaxed);
        }
        f.sync_all()?;
        drop(f);
        let got = h.finalize().iter().map(|b| format!("{b:02x}")).collect::<String>();
        if got != sha {
            bail!("הקובץ שהורד פגום (החתימה אינה תואמת). נסו שוב מאוחר יותר.");
        }
        if swap || !out.exists() {
            okpack::swap_in(out, &part)?;
        } else {
            bail!("כבר קיים קובץ בשם הזה: {}", out.display());
        }
        Ok(())
    })();
    if r.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    r
}

/// `{job}` → {state, done, total, out, error}
pub fn status(a: &Value) -> Result<Value> {
    let id = a.get("job").and_then(|v| v.as_u64()).unwrap_or(0);
    let j = jobs().lock().get(&id).cloned().ok_or_else(|| anyhow!("אין הורדה כזו"))?;
    let st = j.state.lock().clone();
    Ok(json!({ "state": st.0, "error": st.1, "done": j.done.load(Ordering::Relaxed), "total": j.total.load(Ordering::Relaxed), "out": j.out.to_string_lossy() }))
}

pub fn stop(a: &Value) -> Result<Value> {
    let id = a.get("job").and_then(|v| v.as_u64()).unwrap_or(0);
    if let Some(j) = jobs().lock().get(&id) {
        j.stop.store(true, Ordering::SeqCst);
    }
    Ok(Value::Null)
}

/// Where downloaded packs are kept: `<data>/packs`.
pub fn dir(data_dir: &Path) -> PathBuf {
    data_dir.join("packs")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a tiny web server that serves one file, for the tests
    fn serve(body: Vec<u8>, need_token: Option<&'static str>) -> String {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = l.local_addr().unwrap();
        std::thread::spawn(move || {
            for s in l.incoming().take(8) {
                let mut s = s.unwrap();
                let mut req = vec![0u8; 8192];
                let n = s.read(&mut req).unwrap_or(0);
                let req = String::from_utf8_lossy(&req[..n]).to_string();
                let ok = need_token.map(|t| req.contains(&format!("Bearer {t}"))).unwrap_or(true);
                if ok {
                    let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len());
                    let _ = s.write_all(&body);
                } else {
                    let _ = write!(s, "HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                }
            }
        });
        format!("http://{addr}/f")
    }

    fn wait(job: &Value) -> Value {
        let t0 = std::time::Instant::now();
        loop {
            let s = status(job).unwrap();
            if s["state"] != "running" {
                return s;
            }
            assert!(t0.elapsed() < Duration::from_secs(20));
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    #[test]
    fn downloads_checks_and_replaces() {
        let d = tempfile::tempdir().unwrap();
        let body = b"new pack bytes".to_vec();
        let sha: String = Sha256::digest(&body).iter().map(|b| format!("{b:02x}")).collect();
        let out = d.path().join("p.okpack");
        std::fs::write(&out, b"old").unwrap();
        // a wrong signature never touches the pack
        let url = serve(body.clone(), None);
        let j = start(&json!({ "url": url, "sha256": "00", "out": out.to_string_lossy(), "swap": true })).unwrap();
        assert_eq!(wait(&j)["state"], "error");
        assert_eq!(std::fs::read(&out).unwrap(), b"old");
        // the right one replaces it
        let url = serve(body.clone(), None);
        let j = start(&json!({ "url": url, "sha256": sha, "out": out.to_string_lossy(), "swap": true })).unwrap();
        let s = wait(&j);
        assert_eq!(s["state"], "ok", "{s}");
        assert_eq!(s["done"], body.len());
        assert_eq!(std::fs::read(&out).unwrap(), body);
        assert!(!d.path().join("p.okpack.part").exists());
    }

    /// a server that answers by a rule on the whole request (headers included)
    fn serve_by(rule: impl Fn(&str) -> String + Send + 'static) -> String {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = l.local_addr().unwrap();
        std::thread::spawn(move || {
            for s in l.incoming().take(8) {
                let mut s = s.unwrap();
                let mut req = vec![0u8; 8192];
                let n = s.read(&mut req).unwrap_or(0);
                let _ = s.write_all(rule(&String::from_utf8_lossy(&req[..n]).to_lowercase()).as_bytes());
            }
        });
        format!("http://{addr}")
    }

    #[test]
    fn the_token_is_not_sent_on_to_the_storage_server() {
        // GitHub answers a release asset with a redirect to its storage, which refuses requests that carry the token
        let body = b"pack".to_vec();
        let sha: String = Sha256::digest(&body).iter().map(|b| format!("{b:02x}")).collect();
        let store = serve_by(|r| if r.contains("authorization") { "HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".into() } else { "HTTP/1.1 200 OK\r\nContent-Length: 4\r\nConnection: close\r\n\r\npack".into() });
        let api = serve_by(move |r| if r.contains("bearer secret") { format!("HTTP/1.1 302 Found\r\nLocation: {store}/blob\r\nContent-Length: 0\r\nConnection: close\r\n\r\n") } else { "HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".into() });
        let d = tempfile::tempdir().unwrap();
        let out = d.path().join("p.okpack");
        let j = start(&json!({ "url": format!("{api}/asset"), "sha256": sha, "out": out.to_string_lossy(), "token": "secret" })).unwrap();
        let s = wait(&j);
        assert_eq!(s["state"], "ok", "{s}");
        assert_eq!(std::fs::read(&out).unwrap(), body);
    }

    #[test]
    fn a_private_pack_needs_its_token() {
        let d = tempfile::tempdir().unwrap();
        let body = br#"{"version":"2"}"#.to_vec();
        let url = serve(body.clone(), Some("secret"));
        assert!(get_json(&json!({ "url": url })).unwrap_err().to_string().contains("הרשאה"));
        let url = serve(body, Some("secret"));
        assert_eq!(get_json(&json!({ "url": url, "token": "secret" })).unwrap()["version"], "2");
        let _ = d;
    }
}
