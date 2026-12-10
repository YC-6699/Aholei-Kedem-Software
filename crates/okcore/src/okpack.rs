//! Book packs (`.okpack`): the program's own book format.
//!
//! A pack is one SQLite file that holds books, the catalog (categories and their order) and,
//! later, links. The program never knows a book in advance: the tree, the order, the names,
//! the source and the license of every book come from the pack. Packs are layered by priority:
//! when the same work (the same `work` id) is in two packs, the pack with the higher priority
//! is shown and the other one is kept as an alternative.
//!
//! Text is kept per line (a line = a paragraph, a verse, a heading), in chunks compressed with
//! zstd and a dictionary trained on the pack itself. Headings keep their level, and every line
//! has a reference built from the headings above it.

use anyhow::{anyhow, bail, Context, Result};
use parking_lot::Mutex;
use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::OnceLock;

/// The format version written into every pack. A reader refuses a pack with a higher major format.
pub const FORMAT: i64 = 1;
/// Lines in one compressed chunk.
const CHUNK: usize = 64;
/// Text gathered before the dictionary is trained.
const DICT_SAMPLE: usize = 24 * 1024 * 1024;
const DICT_SIZE: usize = 112 * 1024;
const LEVEL: i32 = 19;

const SCHEMA: &str = r#"
CREATE TABLE pack (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE category (id INTEGER PRIMARY KEY, parent INTEGER, title TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0, description TEXT);
CREATE TABLE book (
  id INTEGER PRIMARY KEY,
  work TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  authors TEXT NOT NULL DEFAULT '[]',
  category INTEGER,
  ord INTEGER NOT NULL DEFAULT 0,
  lines INTEGER NOT NULL DEFAULT 0,
  source TEXT,
  license TEXT,
  hash TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE placement (book INTEGER NOT NULL, category INTEGER NOT NULL, ord INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (book, category)) WITHOUT ROWID;
CREATE TABLE section (book INTEGER NOT NULL, idx INTEGER NOT NULL, level INTEGER NOT NULL, ref TEXT NOT NULL, PRIMARY KEY (book, idx)) WITHOUT ROWID;
CREATE TABLE chunk (book INTEGER NOT NULL, n INTEGER NOT NULL, first INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (book, n)) WITHOUT ROWID;
CREATE TABLE dict (id INTEGER PRIMARY KEY, data BLOB NOT NULL);
CREATE TABLE link (
  id INTEGER PRIMARY KEY,
  from_work TEXT NOT NULL, from_ref TEXT NOT NULL, from_start INTEGER, from_end INTEGER,
  to_work TEXT NOT NULL, to_ref TEXT NOT NULL, to_start INTEGER, to_end INTEGER,
  kind TEXT NOT NULL
);
CREATE INDEX link_from ON link (from_work, from_ref);
CREATE INDEX link_to ON link (to_work, to_ref);
"#;

/// What a pack says about itself.
#[derive(Clone, Debug, Default)]
pub struct PackMeta {
    /// a short stable id, such as `otzaria` or `private`
    pub id: String,
    /// the name shown to the user
    pub name: String,
    /// bigger wins when two packs hold the same work
    pub priority: i64,
    /// `open`, `extra` or `private`
    pub kind: String,
    pub version: String,
    /// where updates are looked for (empty = none)
    pub update_url: String,
}

/// One book on its way into a pack.
#[derive(Clone, Debug, Default)]
pub struct BookIn {
    /// the stable id of the work; the same work in two packs has the same id
    pub work: String,
    pub title: String,
    pub authors: Vec<String>,
    /// the category titles from the top of the tree down
    pub category: Vec<String>,
    pub ord: i64,
    pub source: String,
    pub license: String,
    pub lines: Vec<String>,
    pub meta: Value,
}

/// The level of a heading line (`<h1>`…`<h6>`), 0 for text.
pub fn heading_level(line: &str) -> i64 {
    let b = line.trim_start().as_bytes();
    if b.len() > 3 && b[0] == b'<' && (b[1] == b'h' || b[1] == b'H') && (b'1'..=b'6').contains(&b[2]) && (b[3] == b'>' || b[3] == b' ') {
        (b[2] - b'0') as i64
    } else {
        0
    }
}

/// The text of a line without its markup.
pub fn plain(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut tag = false;
    for c in line.chars() {
        match c {
            '<' => tag = true,
            '>' if tag => tag = false,
            _ if !tag => out.push(c),
            _ => {}
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// A reference for every line: the headings above it (from level 2 down, the book's own title is level 1),
/// and for text lines their number under the last heading.
pub fn refs(lines: &[String]) -> Vec<(i64, String)> {
    let mut chain: Vec<(i64, String)> = vec![];
    let mut n = 0usize;
    let mut out = Vec::with_capacity(lines.len());
    for l in lines {
        let lv = heading_level(l);
        if lv > 0 {
            while chain.last().map(|c| c.0 >= lv).unwrap_or(false) {
                chain.pop();
            }
            if lv > 1 {
                chain.push((lv, plain(l)));
            }
            n = 0;
            out.push((lv, chain.iter().map(|c| c.1.as_str()).collect::<Vec<_>>().join(", ")));
        } else {
            n += 1;
            let head = chain.iter().map(|c| c.1.as_str()).collect::<Vec<_>>().join(", ");
            out.push((0, if head.is_empty() { n.to_string() } else { format!("{head}, {n}") }));
        }
    }
    out
}

/// A short fingerprint of a book's text, to see which books changed between two versions.
pub fn fingerprint(lines: &[String]) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for l in lines {
        for b in l.as_bytes().iter().chain(std::iter::once(&b'\n')) {
            h ^= *b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
    }
    format!("{h:016x}")
}

// ------------------------------------------------------------------------------------------
// writing
// ------------------------------------------------------------------------------------------

/// Writes a new pack. Books are kept in memory until enough text has come to train the
/// compression dictionary; from then on they are written as they come.
pub struct Writer {
    conn: Connection,
    meta: PackMeta,
    cats: HashMap<Vec<String>, i64>,
    cat_ord: HashMap<Vec<String>, i64>,
    pending: Vec<BookIn>,
    pending_bytes: usize,
    dict: Option<Vec<u8>>,
    next_book: i64,
    works: HashMap<String, i64>,
}

impl Writer {
    pub fn create(path: &Path, meta: PackMeta) -> Result<Self> {
        if path.exists() {
            std::fs::remove_file(path).with_context(|| format!("cannot replace {}", path.display()))?;
        }
        let conn = Connection::open(path)?;
        conn.execute_batch("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; PRAGMA page_size = 8192;")?;
        conn.execute_batch(SCHEMA)?;
        conn.execute_batch("BEGIN")?;
        Ok(Self { conn, meta, cats: HashMap::new(), cat_ord: HashMap::new(), pending: vec![], pending_bytes: 0, dict: None, next_book: 1, works: HashMap::new() })
    }

    /// The place of a category among its siblings (categories without one come after, by name).
    pub fn category_order(&mut self, path: &[String], ord: i64) {
        self.cat_ord.insert(path.to_vec(), ord);
    }

    fn category(&mut self, path: &[String]) -> Result<Option<i64>> {
        if path.is_empty() {
            return Ok(None);
        }
        if let Some(id) = self.cats.get(path) {
            return Ok(Some(*id));
        }
        let parent = self.category(&path[..path.len() - 1])?;
        let ord = self.cat_ord.get(path).copied().unwrap_or(i64::from(i32::MAX));
        self.conn.execute("INSERT INTO category (parent, title, ord) VALUES (?1, ?2, ?3)", params![parent, path[path.len() - 1], ord])?;
        let id = self.conn.last_insert_rowid();
        self.cats.insert(path.to_vec(), id);
        Ok(Some(id))
    }

    pub fn add(&mut self, b: BookIn) -> Result<()> {
        if b.work.is_empty() {
            bail!("a book without a work id: {}", b.title);
        }
        if self.works.contains_key(&b.work) || self.pending.iter().any(|p| p.work == b.work) {
            bail!("the work id {} is used twice", b.work);
        }
        if self.dict.is_some() {
            return self.write(b);
        }
        self.pending_bytes += b.lines.iter().map(|l| l.len() + 1).sum::<usize>();
        self.pending.push(b);
        if self.pending_bytes >= DICT_SAMPLE {
            self.train()?;
        }
        Ok(())
    }

    fn train(&mut self) -> Result<()> {
        let mut samples: Vec<Vec<u8>> = vec![];
        for b in &self.pending {
            for c in b.lines.chunks(CHUNK) {
                samples.push(c.join("\n").into_bytes());
            }
        }
        let total: usize = samples.iter().map(|s| s.len()).sum();
        // a dictionary helps only with enough samples; a tiny pack is compressed without one
        let dict = if samples.len() >= 64 && total >= 256 * 1024 { zstd::dict::from_samples(&samples, DICT_SIZE).unwrap_or_default() } else { vec![] };
        if !dict.is_empty() {
            self.conn.execute("INSERT INTO dict (id, data) VALUES (1, ?1)", params![dict])?;
        }
        self.dict = Some(dict);
        for b in std::mem::take(&mut self.pending) {
            self.write(b)?;
        }
        Ok(())
    }

    fn write(&mut self, b: BookIn) -> Result<()> {
        let cat = self.category(&b.category)?;
        let id = self.next_book;
        self.next_book += 1;
        self.works.insert(b.work.clone(), id);
        self.conn.execute(
            "INSERT INTO book (id, work, title, authors, category, ord, lines, source, license, hash, meta) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![id, b.work, b.title, serde_json::to_string(&b.authors)?, cat, b.ord, b.lines.len() as i64, b.source, b.license, fingerprint(&b.lines), b.meta.to_string()],
        )?;
        {
            let mut st = self.conn.prepare_cached("INSERT INTO section (book, idx, level, ref) VALUES (?1, ?2, ?3, ?4)")?;
            for (i, (lv, r)) in refs(&b.lines).into_iter().enumerate() {
                st.execute(params![id, i as i64, lv, r])?;
            }
        }
        let dict = self.dict.clone().unwrap_or_default();
        let mut comp = if dict.is_empty() { zstd::bulk::Compressor::new(LEVEL)? } else { zstd::bulk::Compressor::with_dictionary(LEVEL, &dict)? };
        let mut st = self.conn.prepare_cached("INSERT INTO chunk (book, n, first, data) VALUES (?1, ?2, ?3, ?4)")?;
        for (n, c) in b.lines.chunks(CHUNK).enumerate() {
            let data = comp.compress(c.join("\n").as_bytes())?;
            st.execute(params![id, n as i64, (n * CHUNK) as i64, data])?;
        }
        Ok(())
    }

    pub fn finish(mut self) -> Result<()> {
        if self.dict.is_none() {
            self.train()?;
        }
        let m = &self.meta;
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        for (k, v) in [
            ("format", FORMAT.to_string()),
            ("id", m.id.clone()),
            ("name", m.name.clone()),
            ("priority", m.priority.to_string()),
            ("kind", m.kind.clone()),
            ("version", m.version.clone()),
            ("update_url", m.update_url.clone()),
            ("created", now.to_string()),
        ] {
            self.conn.execute("INSERT INTO pack (key, value) VALUES (?1, ?2)", params![k, v])?;
        }
        self.conn.execute_batch("COMMIT; ANALYZE;")?;
        self.conn.execute_batch("VACUUM")?;
        Ok(())
    }
}

// ------------------------------------------------------------------------------------------
// reading
// ------------------------------------------------------------------------------------------

struct Pack {
    conn: Connection,
    dict: Vec<u8>,
    sig: (u64, i64),
}

fn packs() -> &'static Mutex<HashMap<String, Pack>> {
    static P: OnceLock<Mutex<HashMap<String, Pack>>> = OnceLock::new();
    P.get_or_init(|| Mutex::new(HashMap::new()))
}

fn sig_of(path: &str) -> (u64, i64) {
    std::fs::metadata(path)
        .map(|m| (m.len(), m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs() as i64).unwrap_or(0)))
        .unwrap_or((0, 0))
}

fn connect(path: &str) -> Result<Pack> {
    // read-only and immutable: a pack is never changed in place (an update replaces the whole file)
    let uri = format!("file:{}?immutable=1", path.replace('\\', "/").replace('?', "%3f").replace('#', "%23"));
    let conn = Connection::open_with_flags(uri, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI | OpenFlags::SQLITE_OPEN_NO_MUTEX)?;
    let format: Option<String> = conn.query_row("SELECT value FROM pack WHERE key = 'format'", [], |r| r.get(0)).optional().map_err(|_| anyhow!("הקובץ אינו חבילת ספרים"))?;
    let format: i64 = format.and_then(|f| f.parse().ok()).ok_or_else(|| anyhow!("הקובץ אינו חבילת ספרים"))?;
    if format > FORMAT {
        bail!("החבילה נוצרה בגרסה חדשה יותר של התוכנה. יש לעדכן את התוכנה כדי לקרוא אותה.");
    }
    let dict: Vec<u8> = conn.query_row("SELECT data FROM dict WHERE id = 1", [], |r| r.get(0)).optional()?.unwrap_or_default();
    Ok(Pack { conn, dict, sig: sig_of(path) })
}

fn with_pack<T>(path: &str, f: impl FnOnce(&Pack) -> Result<T>) -> Result<T> {
    let mut g = packs().lock();
    let fresh = g.get(path).map(|p| p.sig == sig_of(path)).unwrap_or(false);
    if !fresh {
        g.insert(path.to_string(), connect(path)?);
    }
    f(g.get(path).expect("just opened"))
}

fn meta_of(p: &Pack) -> Result<serde_json::Map<String, Value>> {
    let mut m = serde_json::Map::new();
    let mut st = p.conn.prepare("SELECT key, value FROM pack")?;
    for r in st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?.flatten() {
        let v = if r.0 == "priority" || r.0 == "format" { json!(r.1.parse::<i64>().unwrap_or(0)) } else { json!(r.1) };
        m.insert(r.0, v);
    }
    Ok(m)
}

/// A pack's own description and catalog: categories (with parent and order) and books.
pub fn open(path: &str) -> Result<Value> {
    with_pack(path, |p| {
        let meta = meta_of(p)?;
        let mut cats = vec![];
        let mut st = p.conn.prepare("SELECT id, parent, title, ord FROM category ORDER BY id")?;
        for r in st.query_map([], |r| Ok(json!({ "id": r.get::<_, i64>(0)?, "parent": r.get::<_, Option<i64>>(1)?, "title": r.get::<_, String>(2)?, "ord": r.get::<_, i64>(3)? })))? {
            cats.push(r?);
        }
        let mut books = vec![];
        let mut st = p.conn.prepare("SELECT id, work, title, authors, category, ord, lines, source, license, hash FROM book ORDER BY id")?;
        for r in st.query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?, "work": r.get::<_, String>(1)?, "title": r.get::<_, String>(2)?,
                "authors": serde_json::from_str::<Value>(&r.get::<_, String>(3)?).unwrap_or(json!([])),
                "cat": r.get::<_, Option<i64>>(4)?, "ord": r.get::<_, i64>(5)?, "lines": r.get::<_, i64>(6)?,
                "source": r.get::<_, Option<String>>(7)?, "license": r.get::<_, Option<String>>(8)?, "hash": r.get::<_, String>(9)?,
            }))
        })? {
            books.push(r?);
        }
        Ok(json!({ "meta": meta, "cats": cats, "books": books }))
    })
}

/// The lines of one book, as they were written (headings as `<hN>` lines).
pub fn book_lines(path: &str, id: i64) -> Result<Vec<String>> {
    with_pack(path, |p| {
        let mut d = if p.dict.is_empty() { zstd::bulk::Decompressor::new()? } else { zstd::bulk::Decompressor::with_dictionary(&p.dict)? };
        let mut st = p.conn.prepare_cached("SELECT data FROM chunk WHERE book = ?1 ORDER BY n")?;
        let mut out = vec![];
        for blob in st.query_map(params![id], |r| r.get::<_, Vec<u8>>(0))? {
            let blob = blob?;
            let size = zstd::zstd_safe::get_frame_content_size(&blob).ok().flatten().unwrap_or((blob.len() * 16) as u64).min(256 * 1024 * 1024) as usize;
            let text = d.decompress(&blob, size.max(16))?;
            out.extend(String::from_utf8_lossy(&text).split('\n').map(str::to_string));
        }
        if out.is_empty() {
            let exists: Option<i64> = p.conn.query_row("SELECT id FROM book WHERE id = ?1", params![id], |r| r.get(0)).optional()?;
            if exists.is_none() {
                bail!("הספר לא נמצא בחבילה");
            }
        }
        Ok(out)
    })
}

pub fn book_text(path: &str, id: i64) -> Result<String> {
    Ok(book_lines(path, id)?.join("\n"))
}

/// The references of a book's lines (level 0 = text, 1..6 = a heading).
pub fn sections(path: &str, id: i64) -> Result<Value> {
    with_pack(path, |p| {
        let mut st = p.conn.prepare_cached("SELECT level, ref FROM section WHERE book = ?1 ORDER BY idx")?;
        let rows: Vec<Value> = st.query_map(params![id], |r| Ok(json!([r.get::<_, i64>(0)?, r.get::<_, String>(1)?])))?.collect::<rusqlite::Result<_>>()?;
        Ok(json!(rows))
    })
}

/// Several packs as one library. Categories are joined by their titles; the order of a category is
/// taken from the lowest-priority pack that has it (the open pack builds the tree, the others add to it).
/// A work that is in more than one pack is shown from the pack with the highest priority, and the
/// others are listed under `alts`.
pub fn catalog(paths: &[String]) -> Result<Value> {
    struct P {
        path: String,
        meta: serde_json::Map<String, Value>,
        info: Value,
    }
    let mut ps = vec![];
    let mut errors = vec![];
    for path in paths {
        match open(path) {
            Ok(info) => ps.push(P { path: path.clone(), meta: info["meta"].as_object().cloned().unwrap_or_default(), info }),
            Err(e) => errors.push(json!({ "path": path, "error": e.to_string() })),
        }
    }
    let prio = |p: &P| p.meta.get("priority").and_then(|v| v.as_i64()).unwrap_or(0);
    // lowest priority first: the base tree comes first, and later packs win on the same work
    let mut order: Vec<usize> = (0..ps.len()).collect();
    order.sort_by_key(|&i| prio(&ps[i]));
    let mut cat_ord: BTreeMap<Vec<String>, i64> = BTreeMap::new();
    let mut works: HashMap<String, (usize, Value)> = HashMap::new();
    let mut alts: HashMap<String, Vec<Value>> = HashMap::new();
    let mut seq: Vec<String> = vec![];
    for &pi in &order {
        let p = &ps[pi];
        let cats: HashMap<i64, (Option<i64>, String, i64)> = p.info["cats"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|c| Some((c["id"].as_i64()?, (c["parent"].as_i64(), c["title"].as_str()?.to_string(), c["ord"].as_i64().unwrap_or(0)))))
            .collect();
        let path_of = |mut id: Option<i64>| {
            let mut out = vec![];
            let mut n = 0;
            while let Some(i) = id {
                let Some((par, t, _)) = cats.get(&i) else { break };
                out.insert(0, t.clone());
                id = *par;
                n += 1;
                if n > 40 {
                    break;
                }
            }
            out
        };
        for (id, (par, _, ord)) in &cats {
            let mut full = path_of(*par);
            full.push(cats[id].1.clone());
            cat_ord.entry(full).or_insert(*ord);
        }
        for b in p.info["books"].as_array().into_iter().flatten() {
            let work = b["work"].as_str().unwrap_or("").to_string();
            let mut e = b.clone();
            e["pack"] = json!(pi);
            e["path"] = json!(path_of(b["cat"].as_i64()));
            if let Some((old_pi, old)) = works.remove(&work) {
                let _ = old_pi;
                alts.entry(work.clone()).or_default().push(json!({ "pack": old["pack"], "id": old["id"], "title": old["title"] }));
            } else {
                seq.push(work.clone());
            }
            works.insert(work, (pi, e));
        }
    }
    let books: Vec<Value> = seq
        .iter()
        .filter_map(|w| {
            let (_, mut e) = works.remove(w)?;
            if let Some(a) = alts.remove(w) {
                e["alts"] = json!(a);
            }
            Some(e)
        })
        .collect();
    let packs: Vec<Value> = ps.iter().map(|p| json!({ "path": p.path, "meta": p.meta, "books": p.info["books"].as_array().map(|a| a.len()).unwrap_or(0) })).collect();
    let cats: Vec<Value> = cat_ord.into_iter().map(|(k, v)| json!({ "path": k, "ord": v })).collect();
    Ok(json!({ "packs": packs, "cats": cats, "books": books, "errors": errors }))
}

// ------------------------------------------------------------------------------------------
// building from a library in the Otzaria layout
// ------------------------------------------------------------------------------------------

/// Settings for [`build_from_otzaria`].
#[derive(Clone, Debug, Default)]
pub struct OtzariaSource {
    /// the folder whose sub-folders are the categories (Otzaria's `אוצריא` folder)
    pub books: std::path::PathBuf,
    /// Otzaria's `metadata.json` (titles, authors, order), if there is one
    pub metadata: Option<std::path::PathBuf>,
    /// put before every work id, such as `otzaria`
    pub work_prefix: String,
    pub source: String,
    pub license: String,
}

fn read_text(p: &Path) -> Result<String> {
    let b = std::fs::read(p)?;
    let b = b.strip_prefix(&[0xEF, 0xBB, 0xBF][..]).unwrap_or(&b);
    Ok(match std::str::from_utf8(b) {
        Ok(s) => s.to_string(),
        Err(_) => encoding_rs::WINDOWS_1255.decode(b).0.into_owned(),
    })
}

/// Turns a folder of books in the Otzaria layout (category folders with `.txt` books) into a pack.
/// Returns the number of books written.
pub fn build_from_otzaria(src: &OtzariaSource, out: &Path, meta: PackMeta) -> Result<usize> {
    let mut md: HashMap<String, Value> = HashMap::new();
    if let Some(m) = &src.metadata {
        let v: Value = serde_json::from_str(&read_text(m)?).with_context(|| format!("cannot read {}", m.display()))?;
        for e in v.as_array().into_iter().flatten() {
            if let Some(t) = e["title"].as_str() {
                md.entry(t.trim().to_string()).or_insert_with(|| e.clone());
            }
        }
    }
    let ord_of = |t: &str| md.get(t).and_then(|e| e["order"].as_f64()).map(|o| o.round() as i64);
    let mut w = Writer::create(out, meta)?;
    let mut files: Vec<std::path::PathBuf> = walkdir::WalkDir::new(&src.books)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file() && e.path().extension().map(|x| x.eq_ignore_ascii_case("txt")).unwrap_or(false))
        .map(|e| e.into_path())
        .collect();
    files.sort();
    let mut n = 0;
    for f in files {
        let rel = f.strip_prefix(&src.books).unwrap_or(&f);
        let mut cat: Vec<String> = rel.parent().map(|p| p.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect()).unwrap_or_default();
        cat.retain(|c| !c.is_empty());
        for i in 1..=cat.len() {
            if let Some(o) = ord_of(&cat[i - 1]) {
                w.category_order(&cat[..i], o);
            }
        }
        let title = f.file_stem().map(|s| s.to_string_lossy().trim().to_string()).unwrap_or_default();
        let text = read_text(&f)?;
        let lines: Vec<String> = text.lines().map(|l| l.trim_end().to_string()).collect();
        let e = md.get(&title);
        let authors: Vec<String> = e
            .and_then(|e| e["author"].as_str())
            .map(|a| a.split(&[',', ';'][..]).map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect())
            .unwrap_or_default();
        let mut extra = serde_json::Map::new();
        if let Some(e) = e {
            for k in ["heShortDesc", "pubDate", "pubPlace", "compDate", "compPlace", "extraTitles"] {
                if !e[k].is_null() {
                    extra.insert(k.into(), e[k].clone());
                }
            }
        }
        let mut wp = cat.clone();
        wp.push(title.clone());
        let work = if src.work_prefix.is_empty() { wp.join("/") } else { format!("{}:{}", src.work_prefix, wp.join("/")) };
        w.add(BookIn {
            work,
            title,
            authors,
            category: cat,
            ord: e.and_then(|e| e["order"].as_f64()).map(|o| o.round() as i64).unwrap_or(i64::from(i32::MAX)),
            source: src.source.clone(),
            license: src.license.clone(),
            lines,
            meta: Value::Object(extra),
        })?;
        n += 1;
    }
    w.finish()?;
    Ok(n)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lines(s: &str) -> Vec<String> {
        s.lines().map(str::to_string).collect()
    }

    #[test]
    fn references_follow_the_headings() {
        let r = refs(&lines("<h1>בראשית</h1>\n<h2>פרק א</h2>\nא\nב\n<h2>פרק ב</h2>\nג"));
        assert_eq!(r[0], (1, String::new()));
        assert_eq!(r[1], (2, "פרק א".into()));
        assert_eq!(r[3], (0, "פרק א, 2".into()));
        assert_eq!(r[5], (0, "פרק ב, 1".into()));
    }

    fn book(work: &str, title: &str, cat: &[&str], text: &str) -> BookIn {
        BookIn { work: work.into(), title: title.into(), category: cat.iter().map(|s| s.to_string()).collect(), lines: lines(text), ..Default::default() }
    }

    #[test]
    fn a_pack_keeps_books_order_and_text() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.okpack");
        let mut w = Writer::create(&path, PackMeta { id: "a".into(), name: "א".into(), priority: 10, kind: "open".into(), ..Default::default() }).unwrap();
        w.category_order(&["תנך".into()], 1);
        w.category_order(&["משנה".into()], 2);
        w.add(book("tanakh/bereshit", "בראשית", &["תנך", "תורה"], "<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא")).unwrap();
        w.add(book("mishna/berakhot", "ברכות", &["משנה"], "<h1>ברכות</h1>\nמאימתי")).unwrap();
        assert!(w.add(book("mishna/berakhot", "ברכות", &["משנה"], "")).is_err());
        w.finish().unwrap();
        let p = path.to_string_lossy().to_string();
        let info = open(&p).unwrap();
        assert_eq!(info["meta"]["priority"], 10);
        assert_eq!(info["books"].as_array().unwrap().len(), 2);
        let id = info["books"][0]["id"].as_i64().unwrap();
        assert_eq!(book_text(&p, id).unwrap(), "<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא");
        assert_eq!(sections(&p, id).unwrap()[2], json!([0, "פרק א, 1"]));
        let cat = catalog(&[p.clone()]).unwrap();
        let tanakh = cat["cats"].as_array().unwrap().iter().find(|c| c["path"] == json!(["תנך"])).unwrap();
        assert_eq!(tanakh["ord"], 1);
        assert_eq!(cat["books"][0]["path"], json!(["תנך", "תורה"]));
    }

    #[test]
    fn the_higher_priority_pack_wins_the_same_work() {
        let dir = tempfile::tempdir().unwrap();
        let mk = |name: &str, prio: i64, text: &str, extra: bool| {
            let path = dir.path().join(format!("{name}.okpack"));
            let mut w = Writer::create(&path, PackMeta { id: name.into(), name: name.into(), priority: prio, ..Default::default() }).unwrap();
            w.add(book("tanakh/bereshit", "בראשית", &["תנך"], text)).unwrap();
            if extra {
                w.add(book("private/kuntres", "קונטרס", &["תנך"], "חידוש")).unwrap();
            }
            w.finish().unwrap();
            path.to_string_lossy().to_string()
        };
        let open_p = mk("open", 10, "נוסח רגיל", false);
        let private_p = mk("private", 50, "נוסח מדויק", true);
        let cat = catalog(&[private_p.clone(), open_p.clone()]).unwrap();
        let books = cat["books"].as_array().unwrap();
        assert_eq!(books.len(), 2);
        let b = books.iter().find(|b| b["work"] == "tanakh/bereshit").unwrap();
        let pack = &cat["packs"][b["pack"].as_u64().unwrap() as usize];
        assert_eq!(pack["meta"]["id"], "private");
        assert_eq!(book_text(pack["path"].as_str().unwrap(), b["id"].as_i64().unwrap()).unwrap(), "נוסח מדויק");
        assert_eq!(b["alts"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn otzaria_folders_become_a_pack() {
        let dir = tempfile::tempdir().unwrap();
        let books = dir.path().join("אוצריא");
        std::fs::create_dir_all(books.join("תנך").join("תורה")).unwrap();
        std::fs::create_dir_all(books.join("משנה")).unwrap();
        std::fs::write(books.join("תנך").join("תורה").join("בראשית.txt"), "\u{feff}<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא\n").unwrap();
        std::fs::write(books.join("משנה").join("ברכות.txt"), "<h1>ברכות</h1>\nמאימתי\n").unwrap();
        let md = dir.path().join("metadata.json");
        std::fs::write(&md, r#"[{"title":"תנך","order":1},{"title":"משנה","order":2},{"title":"בראשית","author":"משה רבנו","order":1}]"#).unwrap();
        let out = dir.path().join("o.okpack");
        let n = build_from_otzaria(&OtzariaSource { books, metadata: Some(md), work_prefix: "otz".into(), source: "test".into(), license: "test".into() }, &out, PackMeta { id: "o".into(), ..Default::default() }).unwrap();
        assert_eq!(n, 2);
        let info = open(&out.to_string_lossy()).unwrap();
        let b = info["books"].as_array().unwrap().iter().find(|b| b["title"] == "בראשית").unwrap().clone();
        assert_eq!(b["work"], "otz:תנך/תורה/בראשית");
        assert_eq!(b["authors"], json!(["משה רבנו"]));
        assert_eq!(book_text(&out.to_string_lossy(), b["id"].as_i64().unwrap()).unwrap(), "<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא");
    }
}
