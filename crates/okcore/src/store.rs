//! The user's own data, kept by the program: the reader's settings, notes, highlights, bookmarks,
//! work desks, history, and the library's places — in `<data>/user.sqlite`, one row for every
//! top-level key of the reader's settings object (and `@name` for the desktop keys, such as `@extra`).
//!
//! The window keeps a copy in its own storage, to read at once while the page loads, and sends the
//! keys that changed here (`user_put`). At start (`user_all`) the newer of the two wins: the window's
//! copy, or — when the window's storage was lost — this one, which the window then puts back.
//! The values are the window's JSON text, kept as they came.
use anyhow::Result;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::path::Path;
use std::sync::Mutex;

/// Every write goes through one lock: two windows may save at the same moment.
static LOCK: Mutex<()> = Mutex::new(());

fn open(data: &Path) -> Result<Connection> {
    std::fs::create_dir_all(data)?;
    let db = Connection::open(data.join("user.sqlite"))?;
    db.busy_timeout(std::time::Duration::from_secs(5))?;
    db.execute_batch(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
         CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, t INTEGER NOT NULL);
         CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);",
    )?;
    Ok(db)
}

fn stamp(db: &Connection) -> i64 {
    db.query_row("SELECT v FROM meta WHERE k='t'", [], |r| r.get::<_, String>(0)).ok().and_then(|v| v.parse().ok()).unwrap_or(0)
}

/// Everything kept.
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "UserAll"))]
pub struct All {
    /// when the window last changed it (its own clock, ms)
    pub t: i64,
    /// each key's value, as the JSON text the window gave (in the order they were first kept)
    #[cfg_attr(test, ts(type = "Record<string, string>"))]
    pub data: Map<String, Value>,
}

pub fn all(data: &Path) -> Result<All> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let db = open(data)?;
    let mut st = db.prepare("SELECT k, v FROM kv")?;
    let mut out = Map::new();
    for r in st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))? {
        let (k, v) = r?;
        out.insert(k, Value::String(v));
    }
    Ok(All { t: stamp(&db), data: out })
}

/// The keys that changed.
#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "UserPut"))]
pub struct Put {
    /// when the window changed them (its own clock, ms)
    #[cfg_attr(test, ts(optional = nullable))]
    pub t: Option<i64>,
    /// each key's new value, as JSON text
    #[cfg_attr(test, ts(optional = nullable, type = "Record<string, string>"))]
    pub set: Option<Map<String, Value>>,
    /// the keys to remove
    #[cfg_attr(test, ts(optional = nullable))]
    pub del: Option<Vec<String>>,
    /// the keys not in `set` are removed
    #[cfg_attr(test, ts(optional = nullable))]
    pub replace: Option<bool>,
}

/// What `put` answers: the time kept, and how many keys are kept now.
#[derive(Serialize, PartialEq, Debug)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "UserKept"))]
pub struct Kept {
    pub t: i64,
    pub n: i64,
}

/// Keeps the keys that changed.
pub fn put(data: &Path, a: &Put) -> Result<Kept> {
    let t = a.t.unwrap_or(0);
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut db = open(data)?;
    let tx = db.transaction()?;
    if a.replace.unwrap_or(false) {
        tx.execute("DELETE FROM kv", [])?;
    }
    if let Some(set) = &a.set {
        let mut st = tx.prepare("INSERT INTO kv(k, v, t) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = excluded.v, t = excluded.t")?;
        for (k, v) in set {
            // the window sends JSON text; any other value is kept as its JSON
            let text = match v {
                Value::String(s) => s.clone(),
                other => other.to_string(),
            };
            st.execute(params![k, text, t])?;
        }
    }
    if let Some(del) = &a.del {
        let mut st = tx.prepare("DELETE FROM kv WHERE k = ?1")?;
        for k in del {
            st.execute(params![k])?;
        }
    }
    if t > 0 {
        tx.execute("INSERT INTO meta(k, v) VALUES ('t', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v", params![t.to_string()])?;
    }
    tx.commit()?;
    let n: i64 = db.query_row("SELECT count(*) FROM kv", [], |r| r.get(0))?;
    Ok(Kept { t: stamp(&db), n })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn keeps_changes_and_replaces() {
        let d = std::env::temp_dir().join(format!("ok-store-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        let all = |d: &Path| serde_json::to_value(all(d).unwrap()).unwrap();
        let put = |d: &Path, a: Value| put(d, &serde_json::from_value(a).unwrap()).unwrap();
        assert_eq!(all(&d), json!({ "t": 0, "data": {} }));
        put(&d, json!({ "t": 5, "set": { "fs": "22", "notes": "{\"a\":1}", "@extra": "[\"C:/x\"]" } }));
        put(&d, json!({ "t": 9, "set": { "fs": "24" }, "del": ["notes"] }));
        assert_eq!(all(&d), json!({ "t": 9, "data": { "fs": "24", "@extra": "[\"C:/x\"]" } }));
        let r = put(&d, json!({ "t": 12, "set": { "theme": "\"dark\"" }, "replace": true }));
        assert_eq!(r, Kept { t: 12, n: 1 });
        assert_eq!(all(&d), json!({ "t": 12, "data": { "theme": "\"dark\"" } }));
        let _ = std::fs::remove_dir_all(&d);
    }
}
