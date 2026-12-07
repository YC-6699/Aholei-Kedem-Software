//! Direct folder and file access for the reader (the desktop app needs no browser permissions).

use anyhow::Result;
use serde_json::{json, Value};
use std::io::{Read, Seek, SeekFrom};

fn ms(m: &std::fs::Metadata) -> i64 {
    m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0)
}

pub fn list(path: &str) -> Result<Value> {
    let mut out = vec![];
    for e in std::fs::read_dir(path)? {
        let Ok(e) = e else { continue };
        let name = e.file_name().to_string_lossy().to_string();
        let Ok(ft) = e.file_type() else { continue };
        let m = e.metadata().ok();
        if ft.is_dir() {
            out.push(json!({ "name": name, "kind": "directory" }));
        } else if ft.is_file() {
            out.push(json!({ "name": name, "kind": "file", "size": m.as_ref().map(|m| m.len()).unwrap_or(0), "mtime": m.as_ref().map(ms).unwrap_or(0) }));
        }
    }
    Ok(Value::Array(out))
}

pub fn stat(path: &str) -> Value {
    match std::fs::metadata(path) {
        Ok(m) => json!({ "exists": true, "kind": if m.is_dir() { "directory" } else { "file" }, "size": m.len(), "mtime": ms(&m) }),
        Err(_) => json!({ "exists": false }),
    }
}

pub fn read_range(path: &str, start: u64, end: Option<u64>) -> Result<Vec<u8>> {
    let mut f = std::fs::File::open(path)?;
    let len = f.metadata()?.len();
    let end = end.unwrap_or(len).min(len);
    let start = start.min(end);
    f.seek(SeekFrom::Start(start))?;
    let mut buf = vec![0u8; (end - start) as usize];
    f.read_exact(&mut buf)?;
    Ok(buf)
}
