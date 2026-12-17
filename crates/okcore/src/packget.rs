//! Downloading book packs and their updates from the internet.
//!
//! A pack's `update_url` points to a manifest (JSON). A download runs in the background and is
//! watched by its job number; the file is checked against its sha256 before it is put in place,
//! so a broken or partial download never replaces a pack. Private packs come from GitHub release
//! assets and need the subscriber's token (`Authorization: Bearer …`). A big pack may be published
//! in parts (`file.parts`), downloaded one after the other into one file.
//!
//! A pack file the user received is imported: copied into `<data>/packs` (in the background, with
//! its progress), and from then on the program uses and updates only its own copy. The user's file
//! is only read, never changed, moved or deleted.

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

/// Certificates are checked by the system (Windows' own store), not only by a built-in list: many
/// users sit behind an internet filter that inspects secure connections with its own root
/// certificate, installed in Windows. The in-app updater does the same.
pub(crate) fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .tls_config(ureq::tls::TlsConfig::builder().root_certs(ureq::tls::RootCerts::PlatformVerifier).build())
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_recv_response(Some(Duration::from_secs(60)))
        .http_status_as_error(false)
        .build()
        .into()
}

/// A public GitHub address (a repository's raw files, a release's public download, GitHub's storage): never
/// sent a key. The public libraries live there; a user's library key (or an old pack's own key) sent along
/// could only be refused, if it ever expires.
fn public_github(url: &str) -> bool {
    let host = url.split("://").nth(1).unwrap_or("").split(['/', '?', '#']).next().unwrap_or("").to_ascii_lowercase();
    matches!(host.as_str(), "raw.githubusercontent.com" | "github.com" | "objects.githubusercontent.com" | "release-assets.githubusercontent.com")
}

/// The program's repositories that were renamed (`app.json` → `repoMoves`, "old=new;old=new"). GitHub
/// sends a request for the old name on to the new one, but leaves out the key on the way, so a private
/// repository answers "not found": then the same address is asked again under the new name.
pub(crate) fn moved(url: &str) -> Option<String> {
    let low = url.to_ascii_lowercase();
    env!("OK_REPO_MOVES").split(';').filter_map(|m| m.split_once('=')).find_map(|(old, new)| {
        let key = format!("/{}/", old.to_ascii_lowercase());
        low.find(&key).map(|i| format!("{}/{}/{}", &url[..i], new, &url[i + key.len()..]))
    })
}

fn request(url: &str, token: Option<&str>, accept: &str) -> Result<ureq::http::Response<ureq::Body>> {
    match request1(url, token, accept) {
        Err(e) if e.to_string().contains("לא נמצא") => match moved(url) {
            Some(u) => request1(&u, token, accept),
            None => Err(e),
        },
        r => r,
    }
}

fn request1(url: &str, token: Option<&str>, accept: &str) -> Result<ureq::http::Response<ureq::Body>> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        bail!("כתובת לא תקינה: {url}");
    }
    let mut r = agent().get(url).header("Accept", accept).header("User-Agent", concat!("ohalei-kedem/", env!("CARGO_PKG_VERSION")));
    if let Some(t) = token.filter(|t| !t.trim().is_empty() && !public_github(url)) {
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
    serde_json::from_str(&text).map_err(|_| anyhow!("התשובה מהשרת אינה קובץ עדכונים תקין"))
}

/// A short text file (a model's `version.txt`, mikdash.rs), at most 1 MB.
pub fn get_text(url: &str) -> Result<String> {
    let mut res = request(url, None, "text/plain")?;
    Ok(res.body_mut().with_config().limit(1024 * 1024).read_to_string()?)
}

pub(crate) struct Job {
    done: AtomicU64,
    total: AtomicU64,
    stop: AtomicBool,
    /// running | ok | error | stopped
    state: Mutex<(String, Option<String>)>,
    out: PathBuf,
    /// the file is ready, but it could not take the old pack's place yet: it will at the next start
    deferred: AtomicBool,
}

fn jobs() -> &'static Mutex<HashMap<u64, Arc<Job>>> {
    static J: OnceLock<Mutex<HashMap<u64, Arc<Job>>>> = OnceLock::new();
    J.get_or_init(|| Mutex::new(HashMap::new()))
}
static NEXT: AtomicU64 = AtomicU64::new(1);

/// Starts a download in the background. `{url | parts:[{url,size}], sha256, size?, out, token?, swap?}`:
/// the file (the parts joined in their order) goes to `out` only when its sha256 is right; with
/// `swap` it replaces the pack there (an update).
pub fn start(a: &Value) -> Result<Value> {
    let s = |k: &str| a.get(k).and_then(|v| v.as_str()).map(str::to_string);
    let parts: Vec<(String, u64)> = match a.get("parts").and_then(|v| v.as_array()).filter(|p| !p.is_empty()) {
        Some(ps) => ps.iter().map(|p| Ok((p.get("url").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסרה כתובת של חלק מהקובץ"))?.to_string(), p.get("size").and_then(|v| v.as_u64()).unwrap_or(0)))).collect::<Result<_>>()?,
        None => vec![(s("url").ok_or_else(|| anyhow!("חסרה כתובת"))?, a.get("size").and_then(|v| v.as_u64()).unwrap_or(0))],
    };
    let sha = s("sha256").ok_or_else(|| anyhow!("חסרה חתימת הקובץ (sha256)"))?.to_lowercase();
    let out = PathBuf::from(s("out").ok_or_else(|| anyhow!("חסר מקום לשמירה"))?);
    let token = s("token");
    let swap = a.get("swap").and_then(|v| v.as_bool()).unwrap_or(false);
    let total: u64 = if parts.len() > 1 { parts.iter().map(|p| p.1).sum() } else { a.get("size").and_then(|v| v.as_u64()).unwrap_or(0) };
    let id = spawn(out.clone(), total, move |job| download(job, &parts, token.as_deref(), &sha, &out, swap))?;
    Ok(json!({ "job": id }))
}

/// Downloads a pack's ready search index and puts it to use: `{url | parts, sha256, size?, token?, id}`
/// (the manifest's `index`). The file is checked by its sha256, unpacked into the data folder and checked
/// again (corpus::install_pack_index); the job's state says when it is in use.
pub fn start_index(data_dir: &Path, a: &Value) -> Result<Value> {
    let s = |k: &str| a.get(k).and_then(|v| v.as_str()).map(str::to_string);
    let parts: Vec<(String, u64)> = match a.get("parts").and_then(|v| v.as_array()).filter(|p| !p.is_empty()) {
        Some(ps) => ps.iter().map(|p| Ok((p.get("url").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסרה כתובת של חלק מהקובץ"))?.to_string(), p.get("size").and_then(|v| v.as_u64()).unwrap_or(0)))).collect::<Result<_>>()?,
        None => vec![(s("url").ok_or_else(|| anyhow!("חסרה כתובת"))?, a.get("size").and_then(|v| v.as_u64()).unwrap_or(0))],
    };
    let sha = s("sha256").ok_or_else(|| anyhow!("חסרה חתימת הקובץ (sha256)"))?.to_lowercase();
    let id: String = s("id").unwrap_or_default().chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
    let dir = data_dir.join("corpus-packs");
    std::fs::create_dir_all(&dir)?;
    let out = dir.join(format!("{}.okindex", if id.is_empty() { "pack" } else { &id }));
    let token = s("token");
    let total: u64 = if parts.len() > 1 { parts.iter().map(|p| p.1).sum() } else { a.get("size").and_then(|v| v.as_u64()).unwrap_or(0) };
    let data = data_dir.to_path_buf();
    let id = spawn(out.clone(), total, move |job| {
        download(job, &parts, token.as_deref(), &sha, &out, true)?;
        crate::corpus::install_pack_index(&data, &out)?;
        Ok(())
    })?;
    Ok(json!({ "job": id }))
}

/// Runs a job in a background thread below normal priority; its number is returned at once.
pub(crate) fn spawn(out: PathBuf, total: u64, work: impl FnOnce(&Job) -> Result<()> + Send + 'static) -> Result<u64> {
    let job = Arc::new(Job { done: 0.into(), total: total.into(), stop: false.into(), state: Mutex::new(("running".into(), None)), out, deferred: false.into() });
    let id = NEXT.fetch_add(1, Ordering::SeqCst);
    jobs().lock().insert(id, job.clone());
    std::thread::Builder::new().name("pack-download".into()).spawn(move || {
        platform::background_thread();
        let r = work(&job);
        let mut st = job.state.lock();
        *st = match r {
            Ok(()) => ("ok".into(), None),
            Err(_) if job.stop.load(Ordering::SeqCst) => ("stopped".into(), None),
            Err(e) => ("error".into(), Some(format!("{e:#}"))),
        };
    })?;
    Ok(id)
}

fn part_of(out: &Path) -> PathBuf {
    out.with_extension(format!("{}.part", out.extension().and_then(|e| e.to_str()).unwrap_or("")))
}

/// Copies from `from` into `f`, counting the bytes on the job and hashing them, until the end or a stop.
fn pump(job: &Job, from: &mut dyn Read, f: &mut std::fs::File, h: &mut Sha256) -> Result<u64> {
    let mut buf = vec![0u8; 1024 * 1024];
    let mut got = 0u64;
    loop {
        if job.stop.load(Ordering::SeqCst) {
            bail!("stopped");
        }
        let n = from.read(&mut buf)?;
        if n == 0 {
            return Ok(got);
        }
        h.update(&buf[..n]);
        f.write_all(&buf[..n])?;
        got += n as u64;
        job.done.fetch_add(n as u64, Ordering::Relaxed);
    }
}

pub(crate) fn download(job: &Job, parts: &[(String, u64)], token: Option<&str>, sha: &str, out: &Path, swap: bool) -> Result<()> {
    if let Some(d) = out.parent() {
        std::fs::create_dir_all(d)?;
    }
    let part = part_of(out);
    let r = (|| -> Result<()> {
        let mut f = std::fs::File::create(&part)?;
        let mut h = Sha256::new();
        for (i, (url, size)) in parts.iter().enumerate() {
            let mut res = request(url, token, "application/octet-stream")?;
            if parts.len() == 1 {
                if let Some(n) = res.headers().get("content-length").and_then(|v| v.to_str().ok()).and_then(|v| v.parse::<u64>().ok()) {
                    job.total.store(n, Ordering::Relaxed);
                }
            }
            let mut body = res.body_mut().with_config().limit(u64::MAX).reader();
            let n = pump(job, &mut body, &mut f, &mut h)?;
            if parts.len() > 1 && *size > 0 && n != *size {
                bail!("חלק {} של הקובץ לא הורד במלואו. נסו שוב מאוחר יותר.", i + 1);
            }
        }
        f.sync_all()?;
        drop(f);
        let got = h.finalize().iter().map(|b| format!("{b:02x}")).collect::<String>();
        if got != sha {
            bail!("הקובץ שהורד פגום (החתימה אינה תואמת). נסו שוב מאוחר יותר.");
        }
        if swap || !out.exists() {
            if !okpack::swap_or_defer(out, &part)? {
                job.deferred.store(true, Ordering::Relaxed);
            }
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
    Ok(json!({ "state": st.0, "error": st.1, "done": j.done.load(Ordering::Relaxed), "total": j.total.load(Ordering::Relaxed), "out": j.out.to_string_lossy(), "deferred": j.deferred.load(Ordering::Relaxed) }))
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

fn same_file(a: &Path, b: &Path) -> bool {
    match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

/// Whether `p` is a file inside the program's packs folder (and not the folder itself).
pub fn is_ours(data_dir: &Path, p: &Path) -> bool {
    let d = dir(data_dir);
    let _ = std::fs::create_dir_all(&d);
    let d = std::fs::canonicalize(&d).unwrap_or(d);
    let p = p.parent().and_then(|x| std::fs::canonicalize(x).ok()).map(|x| x.join(p.file_name().unwrap_or_default())).unwrap_or_else(|| p.to_path_buf());
    p.parent() == Some(d.as_path())
}

/// A file name for a pack's copy, from its id.
fn file_name_for(id: &str) -> String {
    let n: String = id.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '_' }).collect();
    let n = n.trim_matches('.').to_string();
    format!("{}.okpack", if n.is_empty() { "pack".into() } else { n })
}

/// Imports a pack file the user received: `{src, out?}`. The file is checked to be a pack, then
/// copied in the background into the program's packs folder (to `out`, which must be there: the
/// copy of an installed pack with the same id is replaced; else `<id>.okpack`); the copy is checked
/// again and only then put in place. → `{job, out, id}`; `job` is null when `src` already is the copy.
pub fn import_start(data_dir: &Path, a: &Value) -> Result<Value> {
    let src = PathBuf::from(a.get("src").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסר הקובץ"))?);
    let info = okpack::version_info(&src).map_err(|_| anyhow!("הקובץ אינו חבילת ספרים"))?;
    let id = info.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let out = match a.get("out").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
        Some(o) => {
            let o = PathBuf::from(o);
            if !is_ours(data_dir, &o) {
                bail!("מקום לא תקין לחבילה");
            }
            o
        }
        None => dir(data_dir).join(file_name_for(&id)),
    };
    if same_file(&src, &out) {
        return Ok(json!({ "job": null, "out": out.to_string_lossy(), "id": id }));
    }
    let size = std::fs::metadata(&src)?.len();
    let o2 = out.clone();
    let data = data_dir.to_path_buf();
    let job = spawn(out.clone(), size, move |job| import(job, &data, &src, &o2))?;
    Ok(json!({ "job": job, "out": out.to_string_lossy(), "id": id }))
}

/// An update file (`.okdelta`) the user received, for a library installed here (a private library that is
/// never online: its maker sends only what changed, not the whole pack again). `{src, packs: [paths]}`: the
/// update is checked against the installed packs, and applied in the background to the one it was made from;
/// the result takes its place (now, or at the next start when Windows holds it open). The user's file is only read.
pub fn update_file_start(a: &Value) -> Result<Value> {
    let src = PathBuf::from(a.get("src").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסר הקובץ"))?);
    let d = okpack::version_info(&src).map_err(|_| anyhow!("הקובץ אינו קובץ עדכון של ספרייה"))?;
    let g = |v: &Value, k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
    if g(&d, "delta_from").is_empty() && g(&d, "delta_from_hash").is_empty() {
        bail!("הקובץ אינו קובץ עדכון, אלא ספרייה שלמה. ייבאו אותו כקובץ ספרייה.");
    }
    let (id, name) = (g(&d, "id"), g(&d, "name"));
    let packs: Vec<PathBuf> = a.get("packs").and_then(|v| v.as_array()).into_iter().flatten().filter_map(|p| p.as_str()).map(PathBuf::from).collect();
    let mine: Vec<(PathBuf, Value)> = packs.into_iter().filter_map(|p| okpack::version_info(&p).ok().map(|v| (p, v))).filter(|(_, v)| g(v, "id") == id).collect();
    if mine.is_empty() {
        bail!("העדכון הזה שייך לספרייה \"{name}\", והיא אינה מותקנת בתוכנה. ייבאו קודם את הספרייה עצמה.");
    }
    let to = g(&d, "target_hash");
    if let Some((p, v)) = mine.iter().find(|(_, v)| !to.is_empty() && g(v, "books_hash") == to) {
        return Ok(json!({ "job": null, "already": true, "out": p.to_string_lossy(), "version": g(v, "version"), "name": name }));
    }
    let from = g(&d, "delta_from_hash");
    let Some((target, _)) = mine.iter().find(|(_, v)| g(v, "books_hash") == from) else {
        let have = mine.iter().map(|(_, v)| g(v, "version")).collect::<Vec<_>>().join(", ");
        bail!("העדכון הזה מעדכן את \"{name}\" מגרסה {} לגרסה {}, ואצלכם מותקנת גרסה {have}. בקשו את קובץ העדכון שמתאים לגרסה שלכם, או את הספרייה השלמה.", g(&d, "delta_from"), g(&d, "version"));
    };
    let target = target.clone();
    let shown = target.to_string_lossy().to_string();
    let version = g(&d, "version");
    let job = spawn(target.clone(), 0, move |job| {
        let out = target.with_extension("okpack.new");
        let r = okpack::apply_delta(&target, &src, &out).and_then(|_| {
            if !okpack::swap_or_defer(&target, &out)? {
                job.deferred.store(true, Ordering::Relaxed);
            }
            Ok(())
        });
        if r.is_err() {
            let _ = std::fs::remove_file(&out);
        }
        r
    })?;
    Ok(json!({ "job": job, "out": shown, "version": version, "name": name }))
}

fn import(job: &Job, data_dir: &Path, src: &Path, out: &Path) -> Result<()> {
    std::fs::create_dir_all(out.parent().unwrap_or(Path::new(".")))?;
    let part = part_of(out);
    let r = (|| -> Result<()> {
        let mut from = std::fs::File::open(src)?;
        let mut f = std::fs::File::create(&part)?;
        let mut h = Sha256::new();
        let n = pump(job, &mut from, &mut f, &mut h).map_err(|e| if job.stop.load(Ordering::SeqCst) { e } else { anyhow!("העתקת הקובץ נכשלה (אולי אין מספיק מקום בדיסק): {e}") })?;
        if n != std::fs::metadata(src)?.len() {
            bail!("הקובץ השתנה בזמן ההעתקה. נסו שוב.");
        }
        f.sync_all()?;
        drop(f);
        okpack::version_info(&part).map_err(|_| anyhow!("העותק של החבילה פגום. נסו שוב."))?;
        // a ready search index that came inside the file (an exported pack) is taken out, and put to use
        let arch = crate::packindex::import_archive(data_dir, out);
        let _ = std::fs::create_dir_all(arch.parent().unwrap_or(Path::new(".")));
        let had = crate::packindex::take_out(&part, &arch).unwrap_or_else(|e| {
            eprintln!("pack import: the ready index could not be read: {e:#}");
            false
        });
        crate::packindex::cancel(out); // a build of the copy this one replaces
        if !okpack::swap_or_defer(out, &part)? {
            job.deferred.store(true, Ordering::Relaxed);
        }
        if had {
            // of an older version of the program, or broken: the program builds one itself instead
            if let Err(e) = crate::corpus::install_pack_index(data_dir, &arch) {
                eprintln!("pack import: the ready index was not used: {e:#}");
            }
        }
        Ok(())
    })();
    if r.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    r
}

/// Exports the program's own copy of a pack to a file the user chose (`{path, dest}`), to carry it to
/// another computer without the internet; there it is imported as usual (`pack_import`). The copy is made
/// in the background beside the destination (`<dest>.part`), checked, and only then given its name.
/// Only a pack inside the program's packs folder is read. → `{job, out}`
pub fn export_start(data_dir: &Path, a: &Value) -> Result<Value> {
    let src = PathBuf::from(a.get("path").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסר המאגר"))?);
    let dest = PathBuf::from(a.get("dest").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).ok_or_else(|| anyhow!("לא נבחר מקום לשמירה"))?);
    if !is_ours(data_dir, &src) {
        bail!("אפשר לייצא רק מאגר שמותקן בתוכנה");
    }
    if same_file(&src, &dest) || is_ours(data_dir, &dest) {
        bail!("יש לבחור מקום מחוץ לתיקיית המאגרים של התוכנה");
    }
    // an update that waits for the next start (Windows held the pack open) is the newest version: that is what is exported
    let next = okpack::pending_of(&src);
    let src = if next.is_file() && okpack::version_info(&next).is_ok() { next } else { src };
    let info = okpack::version_info(&src).map_err(|_| anyhow!("המאגר פגום"))?;
    // a library whose books may not leave the program (meta `export` = "no": אשכולות, the owner's rule)
    if info.get("export").and_then(|v| v.as_str()) == Some("no") {
        bail!("את המאגר הזה אי אפשר לייצא");
    }
    let size = std::fs::metadata(&src)?.len();
    // the pack's ready search index goes with it, so the other computer can search it at once
    let ix = info.get("id").and_then(|v| v.as_str()).and_then(|id| crate::corpus::get(data_dir).ok()?.pack_index_dir(id));
    let ix_size: u64 = ix.as_ref().map(|d| dir_size(d)).unwrap_or(0);
    let d2 = dest.clone();
    let job = spawn(dest.clone(), size + ix_size / 2, move |job| export(job, &src, &d2, ix.as_deref()))?;
    Ok(json!({ "job": job, "out": dest.to_string_lossy(), "index": ix_size > 0 }))
}

fn dir_size(d: &Path) -> u64 {
    std::fs::read_dir(d)
        .map(|r| {
            r.flatten()
                .map(|e| match e.file_type() {
                    Ok(t) if t.is_dir() => dir_size(&e.path()),
                    _ => e.metadata().map(|m| m.len()).unwrap_or(0),
                })
                .sum()
        })
        .unwrap_or(0)
}

fn export(job: &Job, src: &Path, dest: &Path, ix: Option<&Path>) -> Result<()> {
    let part = PathBuf::from(format!("{}.part", dest.display()));
    let r = (|| -> Result<()> {
        let mut from = std::fs::File::open(src)?;
        let mut f = std::fs::File::create(&part).map_err(|e| anyhow!("אי אפשר לכתוב במקום שנבחר: {e}"))?;
        let mut h = Sha256::new();
        let n = pump(job, &mut from, &mut f, &mut h).map_err(|e| if job.stop.load(Ordering::SeqCst) { e } else { anyhow!("ההעתקה נכשלה (אולי אין מספיק מקום בדיסק): {e}") })?;
        if n != std::fs::metadata(src)?.len() {
            bail!("המאגר השתנה בזמן ההעתקה (אולי התעדכן). נסו שוב.");
        }
        f.sync_all()?;
        drop(f);
        if let Some(ix) = ix {
            let tmp = PathBuf::from(format!("{}.index.part", dest.display()));
            crate::packindex::embed(ix, &part, &tmp, &|n| {
                job.done.fetch_add(n, Ordering::Relaxed);
            })
            .map_err(|e| anyhow!("צירוף אינדקס החיפוש לקובץ נכשל (אולי אין מספיק מקום בדיסק): {e}"))?;
            let t = job.total.load(Ordering::Relaxed).max(job.done.load(Ordering::Relaxed));
            job.total.store(t, Ordering::Relaxed);
        }
        okpack::version_info(&part).map_err(|_| anyhow!("העותק פגום. נסו שוב."))?;
        let _ = std::fs::remove_file(dest);
        std::fs::rename(&part, dest)?;
        Ok(())
    })();
    if r.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    r
}

/// Deletes the program's own copy of a pack (`{path}`), with what an update may have left beside it.
/// Only a file inside the program's packs folder: the user's own files are never deleted.
pub fn remove(data_dir: &Path, a: &Value) -> Result<Value> {
    let p = PathBuf::from(a.get("path").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסר הקובץ"))?);
    if !is_ours(data_dir, &p) {
        return Ok(json!(false));
    }
    let id = okpack::version_info(&p).ok().and_then(|v| v.get("id").and_then(|x| x.as_str()).map(str::to_string));
    okpack::forget(&p);
    crate::packindex::cancel(&p);
    // its ready search index goes with it (one of a library that is removed takes room for nothing)
    if let (Some(id), Ok(c)) = (id, crate::corpus::get(data_dir)) {
        c.remove_pack_index(&id);
    }
    for x in [part_of(&p), p.with_extension("okpack.bak"), okpack::pending_of(&p), PathBuf::from(format!("{}.delta", p.display())), PathBuf::from(format!("{}.new", p.display()))] {
        let _ = std::fs::remove_file(x);
    }
    match std::fs::remove_file(&p) {
        Ok(()) => Ok(json!(true)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(json!(true)),
        Err(e) => Err(e.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renamed_repositories() {
        assert_eq!(moved("https://api.github.com/repos/YC-6699/Aholei-Kedem-Books/releases/assets/5").as_deref(), Some("https://api.github.com/repos/YC-6699/Eshkolot-Books/releases/assets/5"));
        assert_eq!(moved("https://github.com/yc-6699/aholei-kedem-software/releases/latest/download/x").as_deref(), Some("https://github.com/YC-6699/Eshkolot/releases/latest/download/x"));
        assert_eq!(moved("https://example.com/YC-6699/Other/x"), None);
    }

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
        let store =
            serve_by(|r| if r.contains("authorization") { "HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".into() } else { "HTTP/1.1 200 OK\r\nContent-Length: 4\r\nConnection: close\r\n\r\npack".into() });
        let api = serve_by(move |r| {
            if r.contains("bearer secret") {
                format!("HTTP/1.1 302 Found\r\nLocation: {store}/blob\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            } else {
                "HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".into()
            }
        });
        let d = tempfile::tempdir().unwrap();
        let out = d.path().join("p.okpack");
        let j = start(&json!({ "url": format!("{api}/asset"), "sha256": sha, "out": out.to_string_lossy(), "token": "secret" })).unwrap();
        let s = wait(&j);
        assert_eq!(s["state"], "ok", "{s}");
        assert_eq!(std::fs::read(&out).unwrap(), body);
    }

    #[test]
    fn public_github_addresses_get_no_key() {
        assert!(public_github("https://raw.githubusercontent.com/YC-6699/Aholei-Kedem-Library/main/index.json"));
        assert!(public_github("https://github.com/YC-6699/Aholei-Kedem-Library/releases/download/otzaria-1/otzaria.okpack"));
        assert!(public_github("https://objects.githubusercontent.com/x?y"));
        assert!(!public_github("https://api.github.com/repos/YC-6699/Aholei-Kedem-Books/contents/index.json"));
        assert!(!public_github("http://127.0.0.1:8792/file"));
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

    #[test]
    fn a_pack_in_parts_is_joined_and_checked_as_one_file() {
        let d = tempfile::tempdir().unwrap();
        let body = b"first part|second part".to_vec();
        let sha: String = Sha256::digest(&body).iter().map(|b| format!("{b:02x}")).collect();
        let (a, b) = body.split_at(11);
        let parts = json!([{ "url": serve(a.to_vec(), None), "size": a.len() }, { "url": serve(b.to_vec(), None), "size": b.len() }]);
        let out = d.path().join("p.okpack");
        let s = wait(&start(&json!({ "parts": parts, "sha256": sha, "out": out.to_string_lossy() })).unwrap());
        assert_eq!(s["state"], "ok", "{s}");
        assert_eq!(s["total"], body.len());
        assert_eq!(std::fs::read(&out).unwrap(), body);
    }

    #[test]
    fn an_update_that_waited_takes_the_packs_place_at_the_next_start() {
        let d = tempfile::tempdir().unwrap();
        let packs = dir(d.path());
        std::fs::create_dir_all(&packs).unwrap();
        let target = packs.join("p.okpack");
        make_pack(&target, "p", "1");
        // a finished update that could not replace the pack (on Windows: the pack was held open)
        make_pack(&okpack::pending_of(&target), "p", "2");
        // and a broken one of another pack, which is only removed
        std::fs::write(packs.join("q.okpack.next"), b"not a pack").unwrap();
        let _ = crate::engine::Engine::open(d.path()).unwrap();
        assert_eq!(okpack::version_info(&target).unwrap()["version"], "2");
        assert!(!okpack::pending_of(&target).exists());
        assert!(!packs.join("q.okpack.next").exists() && !packs.join("q.okpack").exists());
        // when nothing holds the pack, an update takes its place at once
        let new = packs.join("p.okpack.part");
        make_pack(&new, "p", "3");
        assert!(okpack::swap_or_defer(&target, &new).unwrap());
        assert_eq!(okpack::version_info(&target).unwrap()["version"], "3");
    }

    fn make_pack(p: &Path, id: &str, version: &str) {
        let mut w = okpack::Writer::create(p, okpack::PackMeta { id: id.into(), name: "שם".into(), version: version.into(), ..Default::default() }).unwrap();
        w.add(okpack::BookIn { work: "w".into(), title: "ספר".into(), category: vec!["ק".into()], lines: vec!["<h1>ספר</h1>".into(), "שורה".into()], ..Default::default() }).unwrap();
        w.finish().unwrap();
    }

    #[test]
    fn a_received_pack_is_copied_into_the_program_and_the_original_is_left_alone() {
        let data = tempfile::tempdir().unwrap();
        let user = tempfile::tempdir().unwrap();
        let src = user.path().join("ספרייה פרטית.okpack");
        make_pack(&src, "my lib", "1");
        let before = std::fs::read(&src).unwrap();
        let r = import_start(data.path(), &json!({ "src": src.to_string_lossy() })).unwrap();
        let out = PathBuf::from(r["out"].as_str().unwrap());
        assert_eq!(out, dir(data.path()).join("my_lib.okpack"));
        assert_eq!(r["id"], "my lib");
        assert_eq!(wait(&r)["state"], "ok");
        assert_eq!(std::fs::read(&out).unwrap(), before);
        assert_eq!(std::fs::read(&src).unwrap(), before);
        assert!(is_ours(data.path(), &out) && !is_ours(data.path(), &src));
        // importing the copy itself does nothing
        assert!(import_start(data.path(), &json!({ "src": out.to_string_lossy() })).unwrap()["job"].is_null());
        // a newer file of the same pack replaces the copy
        let src2 = user.path().join("חדש.okpack");
        make_pack(&src2, "my lib", "2");
        let r = import_start(data.path(), &json!({ "src": src2.to_string_lossy(), "out": out.to_string_lossy() })).unwrap();
        assert_eq!(wait(&r)["state"], "ok");
        assert_eq!(okpack::version_info(&out).unwrap()["version"], "2");
        // a copy can only be put in the program's own folder
        assert!(import_start(data.path(), &json!({ "src": src2.to_string_lossy(), "out": user.path().join("x.okpack").to_string_lossy() })).is_err());
        // a file that is not a pack is refused
        let bad = user.path().join("bad.okpack");
        std::fs::write(&bad, b"not a pack").unwrap();
        assert!(import_start(data.path(), &json!({ "src": bad.to_string_lossy() })).is_err());
        // exporting the program's copy to a place the user chose (to carry it without the internet)
        let dest = user.path().join("לדיסק און קי.okpack");
        let r = export_start(data.path(), &json!({ "path": out.to_string_lossy(), "dest": dest.to_string_lossy() })).unwrap();
        assert_eq!(wait(&r)["state"], "ok");
        assert_eq!(std::fs::read(&dest).unwrap(), std::fs::read(&out).unwrap());
        assert!(!PathBuf::from(format!("{}.part", dest.display())).exists());
        // only a pack of the program's own, and never into the program's own folder
        assert!(export_start(data.path(), &json!({ "path": src2.to_string_lossy(), "dest": user.path().join("y.okpack").to_string_lossy() })).is_err());
        assert!(export_start(data.path(), &json!({ "path": out.to_string_lossy(), "dest": dir(data.path()).join("z.okpack").to_string_lossy() })).is_err());
        // removing: the program's copy is deleted, the user's file never
        assert_eq!(remove(data.path(), &json!({ "path": src.to_string_lossy() })).unwrap(), json!(false));
        assert!(src.exists());
        assert_eq!(remove(data.path(), &json!({ "path": out.to_string_lossy() })).unwrap(), json!(true));
        assert!(!out.exists());
    }

    /// a real secure connection, checked by the system's certificates (needs the internet: `cargo test -- --ignored`)
    #[test]
    #[ignore]
    fn a_secure_site_is_trusted_by_the_system_certificates() {
        let j = get_json(&json!({ "url": "https://api.github.com/repos/YC-6699/Aholei-Kedem-Software/contents/app.json" })).unwrap();
        assert!(j["name"].is_string(), "{j}");
    }
}
