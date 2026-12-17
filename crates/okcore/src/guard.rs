//! Crash safety: some files can make a parser use up all the memory or the stack, and that
//! closes the whole program at once (nothing can catch it). So before every risky step the
//! program writes down what it is about to do. If it was closed in the middle, the next start
//! finds the note, skips the file that did it, and tells the user – no endless crashing.
//!
//! Files in the data folder:
//!   running.marker  – exists while the program runs; removed on a normal exit
//!   activity-*.txt  – what each worker is doing right now (one line per item)
//!   last_crash.json – the report of the last abnormal end, until the window shows it
//!   crash.log       – every report, and every Rust panic, kept for diagnosis

use serde_json::{json, Value};
use std::io::Write;
use std::path::{Path, PathBuf};

/// The program's version, set by the app before the engine opens. A marker left by another
/// version means the program was closed to be updated, not that it crashed.
pub static APP_VERSION: std::sync::OnceLock<String> = std::sync::OnceLock::new();

pub struct Guard {
    dir: PathBuf,
    /// requests from the window that are running now (for the "ipc" activity file)
    inflight: parking_lot::Mutex<std::collections::BTreeMap<u64, String>>,
    seq: std::sync::atomic::AtomicU64,
    /// the "ipc" note: (version written last); writes never hold `inflight`, so requests never wait on the disk for each other
    written: parking_lot::Mutex<u64>,
    version: std::sync::atomic::AtomicU64,
}

/// What was being done when the program ended abnormally.
#[derive(Default, Debug)]
pub struct Crash {
    pub happened: bool,
    /// (worker, item) pairs, e.g. ("index", "C:\…\big.pdf")
    pub items: Vec<(String, String)>,
}

impl Guard {
    pub fn new(dir: &Path) -> Guard {
        Guard { dir: dir.to_path_buf(), inflight: Default::default(), seq: Default::default(), written: Default::default(), version: Default::default() }
    }

    fn activity_file(&self, worker: &str) -> PathBuf {
        self.dir.join(format!("activity-{worker}.txt"))
    }

    /// Called once at start: reads the notes of an abnormal end, then starts a new run.
    pub fn start(&self) -> Crash {
        self.start_as(APP_VERSION.get().map(String::as_str).unwrap_or(""))
    }

    fn start_as(&self, ver: &str) -> Crash {
        let marker = self.dir.join("running.marker");
        let left = std::fs::read_to_string(&marker).ok();
        // "pid time version": a marker of another version (or of one that did not write it) was left by an update
        let updated = !ver.is_empty() && left.as_deref().map(|t| t.split_whitespace().nth(2) != Some(ver)).unwrap_or(false);
        let mut c = Crash { happened: left.is_some() && !updated, items: vec![] };
        // panics written to crash.log during the run that ended abnormally
        if c.happened {
            let since: u64 = std::fs::read_to_string(&marker).ok().and_then(|t| t.split_whitespace().nth(1).and_then(|x| x.parse().ok())).unwrap_or(0);
            if let Ok(log) = std::fs::read_to_string(self.dir.join("crash.log")) {
                for l in log.lines() {
                    let t: u64 = l.strip_prefix('[').and_then(|r| r.split(']').next()).and_then(|x| x.parse().ok()).unwrap_or(0);
                    if t >= since && l.contains("panic") {
                        c.items.push(("panic".into(), l.to_string()));
                    }
                }
            }
        }
        if let Ok(rd) = std::fs::read_dir(&self.dir) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if let Some(worker) = name.strip_prefix("activity-").and_then(|s| s.strip_suffix(".txt")) {
                    if c.happened {
                        if let Ok(t) = std::fs::read_to_string(e.path()) {
                            for l in t.lines().filter(|l| !l.trim().is_empty()) {
                                c.items.push((worker.to_string(), l.to_string()));
                            }
                        }
                    }
                    let _ = std::fs::remove_file(e.path());
                }
            }
        }
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let _ = std::fs::write(&marker, format!("{} {now} {ver}", std::process::id()));
        c
    }

    /// A normal exit.
    pub fn stop(&self) {
        let _ = std::fs::remove_file(self.dir.join("running.marker"));
    }

    /// "This worker is now working on these items" (an empty list: idle).
    pub fn doing(&self, worker: &str, items: &[&str]) {
        let p = self.activity_file(worker);
        if items.is_empty() {
            let _ = std::fs::write(&p, "");
        } else {
            let _ = std::fs::write(&p, items.join("\n"));
        }
    }

    /// A heavy request from the window starts: noted until `end` (see the "ipc" activity file).
    pub fn begin(&self, what: String) -> u64 {
        let id = self.seq.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        self.note(|m| {
            m.insert(id, what);
        });
        id
    }

    pub fn end(&self, id: u64) {
        self.note(|m| {
            m.remove(&id);
        });
    }

    /// Changes the list of running requests and writes it down. The list lock is held only for the
    /// change itself; the file is written afterwards, and an older state never overwrites a newer one.
    fn note(&self, change: impl FnOnce(&mut std::collections::BTreeMap<u64, String>)) {
        use std::sync::atomic::Ordering;
        let (ver, text) = {
            let mut m = self.inflight.lock();
            change(&mut m);
            let ver = self.version.fetch_add(1, Ordering::SeqCst) + 1;
            (ver, m.values().map(|s| s.as_str()).collect::<Vec<_>>().join("\n"))
        };
        let mut w = self.written.lock();
        if ver > *w {
            let _ = std::fs::write(self.activity_file("ipc"), text);
            *w = ver;
        }
    }

    /// Files (or Otzaria-db books) that closed the program while the window read them.
    pub fn bad_files(&self) -> Vec<String> {
        std::fs::read_to_string(self.dir.join("bad-files.txt")).map(|t| t.lines().filter(|l| !l.is_empty()).map(|l| l.to_string()).collect()).unwrap_or_default()
    }

    pub fn add_bad_file(&self, key: &str) {
        let mut t = std::fs::read_to_string(self.dir.join("bad-files.txt")).unwrap_or_default();
        if t.lines().any(|l| l == key) {
            return;
        }
        t.push_str(key);
        t.push('\n');
        let _ = std::fs::write(self.dir.join("bad-files.txt"), t);
    }

    pub fn save_report(&self, report: &Value) {
        let _ = std::fs::write(self.dir.join("last_crash.json"), report.to_string());
        log_line(&self.dir, &format!("abnormal end: {report}"));
    }

    /// The report of the last abnormal end, once.
    pub fn take_report(&self) -> Value {
        let p = self.dir.join("last_crash.json");
        let v = std::fs::read_to_string(&p).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null);
        let _ = std::fs::remove_file(&p);
        v
    }
}

/// One line in crash.log (kept small: the oldest half is dropped past 1 MB).
pub fn log_line(dir: &Path, line: &str) {
    let p = dir.join("crash.log");
    if let Ok(m) = std::fs::metadata(&p) {
        if m.len() > 1024 * 1024 {
            if let Ok(t) = std::fs::read_to_string(&p) {
                let half = t.len() / 2;
                let cut = t[half..].find('\n').map(|i| half + i + 1).unwrap_or(half);
                let _ = std::fs::write(&p, &t[cut..]);
            }
        }
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&p) {
        let t = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let _ = writeln!(f, "[{t}] {line}");
    }
}

/// Rust panics (normally caught, but kept for diagnosis) go to crash.log too.
pub fn install_panic_log(dir: &Path) {
    let dir = dir.to_path_buf();
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let th = std::thread::current();
        let msg = info.payload().downcast_ref::<&str>().map(|s| s.to_string()).or_else(|| info.payload().downcast_ref::<String>().cloned()).unwrap_or_default();
        let at = info.location().map(|l| format!("{}:{}", l.file(), l.line())).unwrap_or_default();
        log_line(&dir, &format!("panic in thread '{}' at {at}: {msg}", th.name().unwrap_or("?")));
        prev(info);
    }));
}

pub fn report(c: &Crash) -> Value {
    json!({
        "t": std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0),
        "items": c.items.iter().map(|(w, i)| json!({ "worker": w, "item": i })).collect::<Vec<_>>(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_what_was_running() {
        let t = tempfile::tempdir().unwrap();
        let g = Guard::new(t.path());
        assert!(!g.start().happened);
        g.doing("index", &["a.pdf"]);
        // the program dies here: no stop()
        let g2 = Guard::new(t.path());
        let c = g2.start();
        assert!(c.happened);
        assert_eq!(c.items, vec![("index".to_string(), "a.pdf".to_string())]);
        g2.stop();
        let c3 = Guard::new(t.path()).start();
        assert!(!c3.happened && c3.items.is_empty());
    }

    #[test]
    fn an_update_is_not_a_crash() {
        let d = tempfile::tempdir().unwrap();
        // left by an older version, which the installer closed
        std::fs::write(d.path().join("running.marker"), "123 456").unwrap();
        std::fs::write(d.path().join("activity-index.txt"), "x.pdf\n").unwrap();
        let c = Guard::new(d.path()).start_as("9.9.9");
        assert!(!c.happened);
        // left by this version: it really ended in the middle
        let c = Guard::new(d.path()).start_as("9.9.9");
        assert!(c.happened);
    }
}
