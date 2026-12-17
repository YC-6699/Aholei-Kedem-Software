//! The tool "מודל בית המקדש": 3D models of the Temple, each one self-contained page (HTML with the model,
//! three.js and its own controls), published APART from the program, so a new version of a model reaches
//! the user at once, without a new version of the program.
//!
//! The models are listed in `app.json` → `mikdashModels` (`{id, name, about?, credit?, license?}` and the
//! place its newest version is announced): either `manifest`, our own form
//! `{version, date?, notes?, file: {url, sha256, size}}` (the model of this program, the release
//! `model-mikdash`), or `versionTxt` + `file`, the form another model's authors publish — a text file whose
//! first lines are the version, the size and the sha256 of the page at `file`. Such a model is downloaded
//! from its authors' own place exactly as they publish it, never copied or changed.
//!
//! None is installed with the program: only a model the user turns on is downloaded, into
//! `<data>/mikdash/<id>`. `mikdash_check {id}` reads the announcement and, when the file differs from the
//! one installed, downloads it in the background (packget's download, checked by sha256 and size before it
//! is used); the installed version is recorded in `installed.json` only then, so a broken download never
//! replaces a model that works. Every version gets a file name of its own (`model-<sha256 head>.html`):
//! the window then never shows an older copy from its cache, and the file the window may still read is
//! never overwritten; the older files are removed afterwards.
//!
//! A manifest may also name `pack: {url, size, sha256}`: the very same page compressed with zstd (smaller,
//! and passed by the web filters many of our users have, which refuse a big HTML page with 418). The program
//! then downloads that, opens it, and checks the page against `file.sha256` — the page itself, byte for byte.
//! Another model's page is published that way by `.github/workflows/mikdash-mirror.yml`, unchanged (its
//! authors' license allows passing it on as it is, with their names and their license), so the program does
//! not depend on their path either.

use crate::contract::{Nothing, Untyped};
use crate::packget;
use anyhow::{anyhow, Result};
use parking_lot::Mutex;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

/// The models of the tool, from `app.json` → `mikdashModels`.
pub fn models() -> &'static Vec<Value> {
    static M: OnceLock<Vec<Value>> = OnceLock::new();
    M.get_or_init(|| serde_json::from_str(env!("OK_MIKDASH_MODELS")).unwrap_or_default())
}

fn model(id: &str) -> Option<&'static Value> {
    models().iter().find(|m| m["id"] == id)
}

pub fn root(data_dir: &Path) -> PathBuf {
    data_dir.join("mikdash")
}

/// A model's id is a folder name: letters, digits, '-' and '_' only.
fn clean_id(id: &str) -> Result<&str> {
    if id.is_empty() || id.len() > 40 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err(anyhow!("מודל לא מוכר: {id}"));
    }
    Ok(id)
}

fn dir(data_dir: &Path, id: &str) -> PathBuf {
    root(data_dir).join(id)
}

fn installed_path(data_dir: &Path, id: &str) -> PathBuf {
    dir(data_dir, id).join("installed.json")
}

fn installed(data_dir: &Path, id: &str) -> Option<Value> {
    let v: Value = serde_json::from_str(&std::fs::read_to_string(installed_path(data_dir, id)).ok()?).ok()?;
    let f = dir(data_dir, id).join(v.get("name")?.as_str()?);
    f.is_file().then(|| {
        let mut v = v;
        v["path"] = json!(f.to_string_lossy());
        v
    })
}

/// A download under way (one per model): its job and what it installs.
struct Pending {
    job: u64,
    rec: Value,
    name: String,
    /// the file downloaded is the page compressed (zstd): opened into `name` when it is checked
    packed: Option<String>,
}
fn pending() -> &'static Mutex<HashMap<String, Pending>> {
    static P: OnceLock<Mutex<HashMap<String, Pending>>> = OnceLock::new();
    P.get_or_init(Default::default)
}
/// The last check of a model that failed: said beside it until one succeeds.
fn errors() -> &'static Mutex<HashMap<String, String>> {
    static E: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    E.get_or_init(Default::default)
}

// ---- the commands (`contract::TABLE` names each; they need only the folder of the program's data)

/// A model, by its id.
#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "MikdashModel"))]
pub(crate) struct OfModel {
    id: String,
}

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "MikdashCheckArgs"))]
pub(crate) struct CheckArgs {
    id: String,
    /// another place where the model's newest version is announced, in the form of `app.json`'s (for testing)
    #[cfg_attr(test, ts(optional = nullable))]
    source: Option<Untyped>,
}

/// Every model: what is installed, a download under way, the last error.
pub(crate) fn mikdash_status(data_dir: &Path, _: Nothing) -> Result<Untyped> {
    status_all(data_dir).map(Untyped)
}

/// Reads the announcement of a model's newest version and downloads it when it is not the one installed.
pub(crate) fn mikdash_check(data_dir: &Path, a: CheckArgs) -> Result<Untyped> {
    check(data_dir, clean_id(&a.id)?, a.source.map(|s| s.0).filter(|s| s.is_object())).map(Untyped)
}

/// Removes a model: only the program's own folder of it.
pub(crate) fn mikdash_remove(data_dir: &Path, a: OfModel) -> Result<()> {
    let id = clean_id(&a.id)?;
    if let Some(p) = pending().lock().remove(id) {
        packget::stop(p.job);
    }
    let _ = std::fs::remove_dir_all(dir(data_dir, id));
    errors().lock().remove(id);
    Ok(())
}

/// `{models: [{id, name, about, credit, license, installed: {version, date, notes, path, size} | null,
/// busy: {done, total} | null, error}]}` — the models of app.json, and any other one installed.
fn status_all(data_dir: &Path) -> Result<Value> {
    let mut out = vec![];
    let mut ids: Vec<String> = models().iter().filter_map(|m| m["id"].as_str().map(str::to_string)).collect();
    if let Ok(rd) = std::fs::read_dir(root(data_dir)) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if e.path().is_dir() && !ids.contains(&n) {
                ids.push(n);
            }
        }
    }
    for id in ids {
        let mut st = status(data_dir, &id)?;
        let m = model(&id).cloned().unwrap_or_else(|| json!({ "name": id }));
        for k in ["name", "about", "credit", "license"] {
            st[k] = m.get(k).cloned().unwrap_or(Value::Null);
        }
        st["id"] = json!(id);
        st["known"] = json!(model(&id).is_some());
        out.push(st);
    }
    Ok(json!({ "models": out }))
}

/// One model's `{installed, busy, error}`. A download that ended is finished here: recorded as installed
/// (or its error kept).
fn status(data_dir: &Path, id: &str) -> Result<Value> {
    let mut busy = Value::Null;
    let mut g = pending().lock();
    if let Some(p) = g.get(id) {
        let st = packget::status(p.job)?;
        match st.state.as_str() {
            "running" => busy = json!({ "done": st.done, "total": st.total }),
            "ok" => {
                let p = g.remove(id).unwrap();
                if let Err(e) = finish(data_dir, id, &p) {
                    errors().lock().insert(id.to_string(), format!("{e:#}"));
                    let _ = std::fs::remove_file(dir(data_dir, id).join(&p.name));
                }
                if let Some(z) = &p.packed {
                    let _ = std::fs::remove_file(dir(data_dir, id).join(z));
                }
            }
            _ => {
                let p = g.remove(id).unwrap();
                let err = st.error.unwrap_or_else(|| "ההורדה נעצרה".into());
                errors().lock().insert(id.to_string(), err);
                let _ = std::fs::remove_file(dir(data_dir, id).join(p.packed.as_ref().unwrap_or(&p.name)));
            }
        }
    }
    drop(g);
    Ok(json!({ "installed": installed(data_dir, id), "busy": busy, "error": errors().lock().get(id) }))
}

fn finish(data_dir: &Path, id: &str, p: &Pending) -> Result<()> {
    if let Some(z) = &p.packed {
        // the page, out of its compressed copy, checked byte for byte against the page announced
        let data = zstd::decode_all(std::fs::File::open(dir(data_dir, id).join(z))?)?;
        let sha: String = {
            use sha2::{Digest, Sha256};
            Sha256::digest(&data).iter().map(|x| format!("{x:02x}")).collect()
        };
        if !p.rec["sha256"].as_str().map(|s| s.eq_ignore_ascii_case(&sha)).unwrap_or(false) {
            return Err(anyhow!("הקובץ שהורד פגום (החתימה אינה תואמת). נסו שוב מאוחר יותר."));
        }
        let tmp = dir(data_dir, id).join(format!("{}.part", p.name));
        std::fs::write(&tmp, &data)?;
        std::fs::rename(&tmp, dir(data_dir, id).join(&p.name))?;
    }
    let mut rec = p.rec.clone();
    rec["name"] = json!(p.name);
    let tmp = installed_path(data_dir, id).with_extension("json.part");
    std::fs::write(&tmp, serde_json::to_vec_pretty(&rec)?)?;
    std::fs::rename(&tmp, installed_path(data_dir, id))?;
    errors().lock().remove(id);
    // the older versions' files
    if let Ok(rd) = std::fs::read_dir(dir(data_dir, id)) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n.starts_with("model-") && n != p.name {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
    Ok(())
}

/// What the model's announcement says now: `{version, date, notes, url, sha256, size}`.
fn announced(src: &Value) -> Result<Value> {
    let bad = || anyhow!("קובץ העדכונים של המודל אינו תקין");
    if let Some(url) = src.get("manifest").and_then(|v| v.as_str()).filter(|u| !u.is_empty()) {
        let m = packget::get_json(url, None)?;
        let f = &m["file"];
        let sha = f["sha256"].as_str().ok_or_else(bad)?.to_lowercase();
        let file = f["url"].as_str().ok_or_else(bad)?;
        let mut a = json!({ "version": m["version"], "date": m["date"], "notes": m["notes"], "url": file, "sha256": sha, "size": f["size"] });
        // the same page compressed
        let pk = &m["pack"];
        if let (Some(u), Some(h)) = (pk["url"].as_str(), pk["sha256"].as_str()) {
            a["pack"] = json!({ "url": u, "sha256": h.to_lowercase(), "size": pk["size"] });
        }
        return Ok(a);
    }
    let vt = src.get("versionTxt").and_then(|v| v.as_str()).filter(|u| !u.is_empty());
    let file = src.get("file").and_then(|v| v.as_str()).filter(|u| !u.is_empty());
    if let (Some(vt), Some(file)) = (vt, file) {
        // the authors' version.txt: the version, the size and the sha256 of the page, a line each
        let text = packget::get_text(vt)?;
        let lines: Vec<&str> = text.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
        let version = lines.first().filter(|v| v.len() <= 40).ok_or_else(bad)?;
        let size: u64 = lines.get(1).and_then(|s| s.parse().ok()).ok_or_else(bad)?;
        let sha = lines.get(2).filter(|s| s.len() == 64 && s.chars().all(|c| c.is_ascii_hexdigit())).ok_or_else(bad)?.to_lowercase();
        return Ok(json!({ "version": version, "date": null, "notes": null, "url": file, "sha256": sha, "size": size }));
    }
    Err(anyhow!("המודל עוד לא פורסם"))
}

/// Reads the model's announcement (`{source}`: another one, for tests) and downloads the model when the
/// installed one is not the newest. → `{installed, busy, error, latest: version, update: bool}`.
fn check(data_dir: &Path, id: &str, source: Option<Value>) -> Result<Value> {
    if pending().lock().contains_key(id) {
        return status(data_dir, id);
    }
    let src = match source {
        Some(s) => s,
        None => model(id).cloned().ok_or_else(|| anyhow!("מודל לא מוכר: {id}"))?,
    };
    let ann = match announced(&src) {
        Ok(m) => m,
        Err(e) => {
            errors().lock().insert(id.to_string(), format!("{e:#}"));
            return Err(e);
        }
    };
    let sha = ann["sha256"].as_str().unwrap_or("").to_string();
    let have = installed(data_dir, id);
    if have.as_ref().and_then(|h| h["sha256"].as_str()).map(|s| s.eq_ignore_ascii_case(&sha)).unwrap_or(false) {
        errors().lock().remove(id);
        let mut st = status(data_dir, id)?;
        st["update"] = json!(false);
        st["latest"] = ann["version"].clone();
        return Ok(st);
    }
    std::fs::create_dir_all(dir(data_dir, id))?;
    let name = format!("model-{}.html", &sha[..sha.len().min(12)]);
    let pk = ann.get("pack").filter(|p| p.is_object());
    let packed = pk.map(|_| format!("model-{}.okmodel", &sha[..sha.len().min(12)]));
    let out = dir(data_dir, id).join(packed.as_ref().unwrap_or(&name));
    let _ = std::fs::remove_file(&out);
    // the compressed page when the announcement names one, else the page itself
    let (from, sha256) = match pk {
        Some(p) => (p, p["sha256"].as_str().ok_or_else(|| anyhow!("חסרה חתימת הקובץ (sha256)"))?.to_string()),
        None => (&ann, sha.clone()),
    };
    let dl = packget::Download { url: from["url"].as_str().map(str::to_string), sha256, size: from["size"].as_u64().unwrap_or(0), out: Some(out.to_string_lossy().into_owned()), ..Default::default() };
    let job = packget::start(dl)?.job;
    let rec = json!({ "version": ann["version"], "date": ann["date"], "notes": ann["notes"], "sha256": sha, "size": ann["size"] });
    pending().lock().insert(id.to_string(), Pending { job, rec, name, packed });
    let mut st = status(data_dir, id)?;
    st["update"] = json!(true);
    st["latest"] = ann["version"].clone();
    Ok(st)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::args;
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

    fn wait(dir: &Path, id: &str) -> Value {
        for _ in 0..200 {
            let st = status(dir, id).unwrap();
            if st["busy"].is_null() {
                return st;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        panic!("the download did not end");
    }

    fn sha(b: &[u8]) -> String {
        Sha256::digest(b).iter().map(|x| format!("{x:02x}")).collect()
    }

    #[test]
    fn installs_updates_and_keeps_a_good_model() {
        let d = tempfile::tempdir().unwrap();
        let id = "t1";
        let v1 = b"<html>model 1</html>".to_vec();
        let v2 = b"<html>model 2</html>".to_vec();
        let m = |v: u32, file: &str, s: &str, n: usize| serde_json::to_vec(&json!({ "version": v, "file": { "url": file, "sha256": s, "size": n } })).unwrap();
        let port = serve(vec![("/v1.html", v1.clone()), ("/v2.html", v2.clone())]);
        // the manifests point at the server just started
        let base = format!("http://127.0.0.1:{port}");
        let port2 =
            serve(vec![("/m1.json", m(1, &format!("{base}/v1.html"), &sha(&v1), v1.len())), ("/m2.json", m(2, &format!("{base}/v2.html"), &sha(&v2), v2.len())), ("/bad.json", m(3, &format!("{base}/v1.html"), &sha(b"other"), v1.len()))]);
        let man = |n: &str| json!({ "id": id, "source": { "manifest": format!("http://127.0.0.1:{port2}/{n}") } });

        assert!(status(d.path(), id).unwrap()["installed"].is_null());
        let r = mikdash_check(d.path(), args(man("m1.json"))).unwrap().0;
        assert_eq!(r["update"], true);
        let st = wait(d.path(), id);
        assert_eq!(st["installed"]["version"], 1);
        let p1 = st["installed"]["path"].as_str().unwrap().to_string();
        assert_eq!(std::fs::read(&p1).unwrap(), v1);

        // the same version again: nothing to download
        let r = mikdash_check(d.path(), args(man("m1.json"))).unwrap().0;
        assert_eq!(r["update"], false);

        // a broken download keeps the model that works
        mikdash_check(d.path(), args(man("bad.json"))).unwrap();
        let st = wait(d.path(), id);
        assert_eq!(st["installed"]["version"], 1);
        assert!(st["error"].as_str().unwrap().contains("פגום"));
        assert!(Path::new(&p1).is_file());

        // a new version: a file of its own, the old one removed
        mikdash_check(d.path(), args(man("m2.json"))).unwrap();
        let st = wait(d.path(), id);
        assert_eq!(st["installed"]["version"], 2);
        assert!(st["error"].is_null());
        let p2 = st["installed"]["path"].as_str().unwrap().to_string();
        assert_ne!(p1, p2);
        assert_eq!(std::fs::read(&p2).unwrap(), v2);
        assert!(!Path::new(&p1).exists());

        // the page compressed: opened and checked against the page itself
        let v3 = b"<html>model 3</html>".to_vec();
        let z3 = zstd::encode_all(&v3[..], 19).unwrap();
        let zbad = zstd::encode_all(&b"<html>other</html>"[..], 19).unwrap();
        let port3 = serve(vec![("/v3.okmodel", z3.clone()), ("/bad.okmodel", zbad.clone())]);
        let mp = |file: &str, z: &[u8]| {
            serde_json::to_vec(&json!({ "version": 3, "file": { "url": "http://127.0.0.1:1/blocked.html", "sha256": sha(&v3), "size": v3.len() },
            "pack": { "url": format!("http://127.0.0.1:{port3}/{file}"), "sha256": sha(z), "size": z.len() } }))
            .unwrap()
        };
        let port4 = serve(vec![("/m3.json", mp("v3.okmodel", &z3)), ("/m3bad.json", mp("bad.okmodel", &zbad))]);
        let man4 = |n: &str| json!({ "id": id, "source": { "manifest": format!("http://127.0.0.1:{port4}/{n}") } });
        mikdash_check(d.path(), args(man4("m3bad.json"))).unwrap();
        let st = wait(d.path(), id);
        assert_eq!(st["installed"]["version"], 2);
        assert!(st["error"].as_str().unwrap().contains("פגום"));
        mikdash_check(d.path(), args(man4("m3.json"))).unwrap();
        let st = wait(d.path(), id);
        assert_eq!(st["installed"]["version"], 3, "{st}");
        assert!(st["error"].is_null());
        let p3 = st["installed"]["path"].as_str().unwrap().to_string();
        assert!(p3.ends_with(".html"));
        assert_eq!(std::fs::read(&p3).unwrap(), v3);
        assert!(!Path::new(&p2).exists());
        assert_eq!(std::fs::read_dir(dir(d.path(), id)).unwrap().count(), 2, "only the page and installed.json");

        // the list names it, though app.json does not
        let all = mikdash_status(d.path(), Nothing {}).unwrap().0;
        assert!(all["models"].as_array().unwrap().iter().any(|m| m["id"] == id && m["installed"]["version"] == 3));

        mikdash_remove(d.path(), args(json!({ "id": id }))).unwrap();
        assert!(!dir(d.path(), id).exists());
    }

    #[test]
    fn a_model_announced_by_its_authors_version_txt() {
        let d = tempfile::tempdir().unwrap();
        let id = "t2";
        let page = b"<html>their model</html>".to_vec();
        let vt = format!("6.0.2\n{}\n{}\n2038381\n{}\n", page.len(), sha(&page), sha(b"x"));
        let port = serve(vec![("/page.html", page.clone()), ("/version.txt", vt.into_bytes()), ("/bad.txt", b"6.0.3\nabc\n".to_vec())]);
        let base = format!("http://127.0.0.1:{port}");
        let src = |v: &str| json!({ "id": id, "source": { "versionTxt": format!("{base}/{v}"), "file": format!("{base}/page.html") } });

        mikdash_check(d.path(), args(src("version.txt"))).unwrap();
        let st = wait(d.path(), id);
        assert_eq!(st["installed"]["version"], "6.0.2");
        assert_eq!(std::fs::read(st["installed"]["path"].as_str().unwrap()).unwrap(), page);

        // a version.txt that is not in the authors' form: said, and the model kept
        assert!(mikdash_check(d.path(), args(src("bad.txt"))).is_err());
        let st = status(d.path(), id).unwrap();
        assert_eq!(st["installed"]["version"], "6.0.2");
        assert!(st["error"].is_string());

        // never a path outside the tool's folder
        assert!(mikdash_check(d.path(), args(json!({ "id": "../x" }))).is_err());
        assert!(mikdash_remove(d.path(), args(json!({ "id": "" }))).is_err());
    }
}
