//! Which lines of a commentary (or a translation, or another edition) go with which place of its base
//! book: the reader's mapOnto (reader/src/01-core.js) and its Otzaria version, which follows Otzaria's
//! line links (reader/src/26-otzaria-links.js). The engine keeps the books it opened, parsed, so the
//! window only asks and draws.

use crate::bookparse::{Addr, Entry, Parsed};
use crate::hebnum::{daf_label, gem, heb, Val};
use anyhow::Result;
use parking_lot::Mutex;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, OnceLock};

// ---------------------------------------------------------------- the books the engine opened

/// at most this many books, and this much text (UTF-16 units), are kept
const KEEP: usize = 24;
const KEEP_SIZE: usize = 80_000_000;

static OPENED: Mutex<Vec<(String, Arc<Parsed>)>> = Mutex::new(Vec::new());

fn key_of(src: &crate::booktext::Src, title: &str) -> String {
    format!("{}\u{1}{title}", src.key())
}

/// A book the reader opened (book_open): kept for mapOnto.
pub fn remember(src: &crate::booktext::Src, title: &str, p: Arc<Parsed>) {
    let k = key_of(src, title);
    let mut o = OPENED.lock();
    o.retain(|(x, _)| *x != k);
    o.push((k, p));
    while o.len() > KEEP || (o.len() > 1 && o.iter().map(|(_, p)| p.size).sum::<usize>() > KEEP_SIZE) {
        o.remove(0);
    }
}

/// The parsed book: the one the reader opened last, or read and parsed now.
fn book(data_dir: &Path, a: &Value) -> Result<Arc<Parsed>> {
    let src = crate::booktext::Src::from_args(a)?;
    let title = a.get("title").and_then(|v| v.as_str()).unwrap_or("");
    let k = key_of(&src, title);
    if let Some(p) = OPENED.lock().iter().find(|(x, _)| *x == k).map(|(_, p)| p.clone()) {
        return Ok(p);
    }
    let bt = crate::booktext::get(data_dir, &src)?;
    let p = Arc::new(crate::bookparse::parse_book(&bt.text, title));
    remember(&src, title, p.clone());
    Ok(p)
}

// ---------------------------------------------------------------- the reader's small helpers

fn val_str(v: &Val) -> String {
    match v {
        Val::N(n) => n.to_string(),
        Val::S(s) => s.clone(),
    }
}
fn join(a: &[Val]) -> String {
    a.iter().map(val_str).collect::<Vec<_>>().join(".")
}
fn addr(e: &Entry) -> Option<&[Val]> {
    match &e.addr {
        Addr::List(v) => Some(v),
        _ => None,
    }
}
fn ord_str(o: Option<i64>) -> String {
    o.map(|x| x.to_string()).unwrap_or_else(|| "undefined".into())
}
/// lineKey: "chapter.verse#n" of a line, or nothing
fn line_key(b: &Parsed, e: &Entry) -> Option<String> {
    let a = addr(e)?;
    if e.h.is_some() || a.len() < b.depth() || b.depth() == 0 {
        return None;
    }
    Some(format!("{}#{}", join(&a[..b.depth()]), ord_str(e.ord)))
}
fn unit_label(kind: Option<&str>, v: &Val) -> String {
    match (kind, v) {
        (Some("daf"), Val::N(n)) => daf_label(*n),
        (Some("name"), _) | (_, Val::S(_)) => val_str(v),
        (_, Val::N(n)) => heb(*n),
    }
}
fn ud(b: &Parsed) -> usize {
    if b.ud == 0 {
        1
    } else {
        b.ud
    }
}
fn is_n(v: Option<&Val>, n: i64) -> bool {
    matches!(v, Some(Val::N(x)) if *x == n)
}

/// One block of lines of the commentary on one place of the base text.
struct Block {
    key: String,
    label: String,
    idx: Vec<usize>,
    v1: Option<i64>,
}

/// unit value of the base text → its blocks, in the order they were met
#[derive(Default)]
struct Res {
    order: Vec<String>,
    by: HashMap<String, Vec<Block>>,
}
impl Res {
    fn arr(&mut self, uv: &str) -> &mut Vec<Block> {
        if !self.by.contains_key(uv) {
            self.order.push(uv.to_string());
        }
        self.by.entry(uv.to_string()).or_default()
    }
    fn to_json(&self) -> Value {
        json!(self
            .order
            .iter()
            .map(|uv| json!([uv, self.by[uv].iter().map(|b| json!([b.key, b.label, b.idx, b.v1])).collect::<Vec<_>>()]))
            .collect::<Vec<_>>())
    }
}

// ---------------------------------------------------------------- mapOnto

/// The reader's mapOnto: by the addresses of the lines.
fn by_addresses(c: &Parsed, b: &Parsed, role: &str) -> Res {
    let mut res = Res::default();
    let (db, dc) = (b.depth(), c.depth());
    let align = (role == "version" || role == "trans") && dc == db;
    // the last block: its unit and its place there
    let mut last: Option<(String, usize)> = None;
    if db == 0 {
        return res;
    }
    for (i, e) in c.e.iter().enumerate() {
        if e.h.is_some() {
            last = None;
            continue;
        }
        let Some(a) = addr(e) else { continue };
        if a.is_empty() {
            continue;
        }
        let (key, label);
        if align {
            if a.len() < db {
                continue;
            }
            key = format!("{}#{}", join(&a[..db]), ord_str(e.ord));
            label = e.ord.map(heb).unwrap_or_else(|| "undefined".into());
        } else if dc > db && a.len() > db {
            key = format!("{}#{}", join(&a[..db]), val_str(&a[db]));
            let mut l = unit_label(c.dom[c.addr_levels[db]], &a[db]);
            if let Some(r) = e.rend.filter(|&r| r != 0) {
                if a.len() == db + 1 {
                    l.push('-');
                    l.push_str(&heb(r).replace(['׳', '״'], ""));
                }
            }
            label = l;
        } else {
            key = join(&a[..db.min(a.len())]);
            label = String::new();
        }
        if a.len() < ud(b) {
            continue;
        }
        let uv = join(&a[..ud(b)]);
        let arr = res.arr(&uv);
        if let Some((luv, li)) = &last {
            if *luv == uv && *li + 1 == arr.len() && arr[*li].key == key {
                arr[*li].idx.push(i);
                continue;
            }
        }
        let v1 = if !align && a.len() == db + 1 { e.rend.filter(|&r| r != 0) } else { None };
        arr.push(Block { key, label, idx: vec![i], v1 });
        last = Some((uv, arr.len() - 1));
    }
    res
}

// ---------------------------------------------------------------- by Otzaria's line links

fn js_s() -> &'static str {
    r"[[\s\x{FEFF}]--\x{85}]"
}
fn daf_he() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(&format!(r"{s}([א-ת]{{1,3}})([.:])(?:{s}|,|$)", s = js_s())).unwrap())
}
fn place_he() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(&format!(r"{s}([א-ת]{{1,4}})([.:])?,{s}*([א-ת]{{1,4}}){s}*$", s = js_s())).unwrap())
}

/// rawToIdx: line of the file → entry (the last entry of that line)
fn raw_to_idx(b: &Parsed) -> HashMap<i64, usize> {
    b.e.iter().enumerate().map(|(i, e)| (e.raw as i64, i)).collect()
}

/// otzIsTitleLine: a short "פרק …" / "הדרן …" line
fn is_title_line(e: &Entry) -> bool {
    static R: OnceLock<Regex> = OnceLock::new();
    let re = R.get_or_init(|| Regex::new(&format!(r"(?:^|{s})(?:פרק|הדרן){s}", s = js_s())).unwrap());
    let p = crate::hebnum::plain_of_html(&e.html);
    let t = crate::hebnum::js_trim(&p);
    t.encode_utf16().count() < 40 && re.is_match(t)
}

struct Target<'a> {
    b: &'a Parsed,
    r2i: HashMap<i64, usize>,
    he_cache: HashMap<String, Option<usize>>,
}

impl<'a> Target<'a> {
    /// otzHeIdx: the line a heRef such as "ביצה ב., א" or "בראשית א, ג" points to
    fn he_idx(&mut self, he: &str) -> Option<usize> {
        if let Some(r) = self.he_cache.get(he) {
            return *r;
        }
        let r = self.he_idx0(he);
        self.he_cache.insert(he.to_string(), r);
        r
    }
    fn he_idx0(&self, he: &str) -> Option<usize> {
        let b = self.b;
        let m = place_he().captures(he)?;
        let a = gem(&m[1]).filter(|&x| x > 0)? as i64;
        let n = gem(&m[3]).filter(|&x| x > 0)? as i64;
        if b.kind0 == "daf" {
            let side = i64::from(m.get(2).map(|x| x.as_str()) == Some(":"));
            let u = b.unit_of_val(&(a * 2 + side).to_string())?;
            let un = &b.units[u];
            let mut c = 0;
            for i in un.start..un.end {
                let e = &b.e[i];
                if e.h.is_none() && line_key(b, e).is_some() && !is_title_line(e) {
                    c += 1;
                    if c == n {
                        return Some(i);
                    }
                }
            }
            None
        } else {
            b.e.iter().position(|e| e.h.is_none() && is_n(addr(e).and_then(|x| x.first()), a) && e.ord == Some(n) && line_key(b, e).is_some())
        }
    }
    /// otzValid: do the line numbers fit this edition of the base text?
    fn valid(&self, l2: &[i32], he: &[String]) -> bool {
        let b = self.b;
        let (mut ok, mut n) = (0usize, 0usize);
        let step = (l2.len() / 40).max(1);
        for j in (0..l2.len()).step_by(step) {
            n += 1;
            let Some(&i) = self.r2i.get(&(l2[j] as i64 - 1)) else { continue };
            let e = &b.e[i];
            if e.h.is_some() {
                continue;
            }
            if let Some(m) = he.get(j).and_then(|h| daf_he().captures(h)) {
                if b.kind0 == "daf" {
                    if let Addr::List(a) = &e.addr {
                        let v = gem(&m[1]).map(|g| g as i64 * 2 + i64::from(&m[2] == ":"));
                        if v.is_none() || !is_n(a.first(), v.unwrap()) {
                            continue;
                        }
                    }
                }
            }
            ok += 1;
        }
        n > 0 && ok as f64 / n as f64 >= 0.75
    }
    /// otzMode: by line numbers, by the heRefs, or not at all
    fn mode(&mut self, l2: &[i32], he: &[String]) -> Option<&'static str> {
        if self.valid(l2, he) {
            return Some("line");
        }
        let (mut ok, mut n) = (0usize, 0usize);
        let step = (he.len() / 30).max(1);
        for j in (0..he.len()).step_by(step) {
            n += 1;
            if self.he_idx(&he[j]).is_some() {
                ok += 1;
            }
        }
        (n > 0 && ok as f64 / n as f64 >= 0.7).then_some("he")
    }
    fn tgt_idx(&mut self, mode: &str, l2: i32, he: &str) -> Option<usize> {
        if mode == "line" {
            let i = *self.r2i.get(&(l2 as i64 - 1))?;
            return self.b.e[i].h.is_none().then_some(i);
        }
        self.he_idx(he)
    }
}

/// The Otzaria version of mapOnto: the commentary's lines go where Otzaria's links put them.
fn by_otzaria(c: &Parsed, b: &Parsed, l: &crate::otzlinks::PairLists) -> Option<Res> {
    let (l1, l2, _, he) = l;
    let mut t = Target { b, r2i: raw_to_idx(b), he_cache: HashMap::new() };
    let mode = t.mode(l2, he)?;
    let cr = raw_to_idx(c);
    let mut at: HashMap<usize, (String, String)> = HashMap::new();
    for j in 0..l1.len() {
        let Some(&ci) = cr.get(&(l1[j] as i64 - 1)) else { continue };
        if c.e[ci].h.is_some() {
            continue;
        }
        let Some(bi) = t.tgt_idx(mode, l2[j], he.get(j).map(|s| s.as_str()).unwrap_or("")) else { continue };
        let be = &b.e[bi];
        let (Some(k), Some(a)) = (line_key(b, be), addr(be)) else { continue };
        at.entry(ci).or_insert_with(|| (k, join(&a[..ud(b).min(a.len())])));
    }
    if at.is_empty() {
        return None;
    }
    let mut res = Res::default();
    let mut cur: Option<&(String, String)> = None;
    let mut last: Option<(String, usize)> = None;
    let mut pend: Vec<usize> = vec![];
    for (i, e) in c.e.iter().enumerate() {
        if let Some(h) = e.h {
            if h <= 2 {
                pend.clear();
            } else {
                pend.push(i);
            }
            cur = None;
            last = None;
            continue;
        }
        if let Some(hit) = at.get(&i) {
            cur = Some(hit);
        }
        let Some((key, uv)) = cur else { continue };
        let arr = res.arr(uv);
        if let Some((luv, li)) = &last {
            if luv == uv && *li + 1 == arr.len() && arr[*li].key == *key {
                arr[*li].idx.push(i);
                pend.clear();
                continue;
            }
        }
        let mut idx = std::mem::take(&mut pend);
        idx.push(i);
        arr.push(Block { key: key.clone(), label: String::new(), idx, v1: None });
        last = Some((uv.clone(), arr.len() - 1));
    }
    Some(res)
}

/// `book_map`: { c: commentary (a book source + title), b: base text, role, cn: [name, title], bn: [name, title],
/// otz: the Otzaria links folder (only when its links are on) } → { res: [[unit, [[key, label, idx, v1], …]], …], otz }
pub fn map(data_dir: &Path, a: &Value) -> Result<Value> {
    let c = book(data_dir, &a["c"])?;
    let b = book(data_dir, &a["b"])?;
    let role = a.get("role").and_then(|v| v.as_str()).unwrap_or("");
    let names = |k: &str| -> Vec<String> { a.get(k).and_then(|v| v.as_array()).map(|v| v.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect()).unwrap_or_default() };
    if let Some(dir) = a.get("otz").and_then(|v| v.as_str()) {
        let (cn, bn) = (names("cn"), names("bn"));
        let cn: Vec<&str> = cn.iter().map(|s| s.as_str()).collect();
        let bn: Vec<&str> = bn.iter().map(|s| s.as_str()).collect();
        if let Some(l) = crate::otzlinks::pair_for(dir, &data_dir.join("otzlinks.sqlite"), &cn, &bn)? {
            if let Some(r) = by_otzaria(&c, &b, &l) {
                return Ok(json!({ "res": r.to_json(), "otz": true }));
            }
        }
    }
    Ok(json!({ "res": by_addresses(&c, &b, role).to_json(), "otz": false }))
}

/// `otz_lines`: { b: a book (source + title), names: [name, title], otz: the links folder } → the reader's
/// otzLinksFor for every line of the book at once: { n: [names], by: { entry: [["t", commentary, its line, type] |
/// ["s", commentary, base text, line there, type, heRef], …] } } — books as their numbers in `n` (a book like
/// בראשית has some 300,000 links: its names once each, not in every link); the window finds the books by name.
pub fn otz_lines(data_dir: &Path, a: &Value) -> Result<Value> {
    let b = book(data_dir, &a["b"])?;
    let dir = a.get("otz").and_then(|v| v.as_str()).unwrap_or("");
    let names: Vec<String> = a.get("names").and_then(|v| v.as_array()).map(|v| v.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect()).unwrap_or_default();
    let names: Vec<&str> = names.iter().map(|s| s.as_str()).collect();
    let (as_tgt, as_src) = crate::otzlinks::pairs_touching(dir, &data_dir.join("otzlinks.sqlite"), &names)?;
    let mut of_raw: HashMap<i64, Vec<usize>> = HashMap::new();
    for (i, e) in b.e.iter().enumerate() {
        of_raw.entry(e.raw as i64).or_default().push(i);
    }
    let mut out: std::collections::BTreeMap<usize, Vec<Value>> = Default::default();
    let mut names_of: HashMap<String, usize> = HashMap::new();
    let mut nlist: Vec<String> = vec![];
    let mut nid = |s: &str| -> usize {
        if let Some(&i) = names_of.get(s) {
            return i;
        }
        names_of.insert(s.to_string(), nlist.len());
        nlist.push(s.to_string());
        nlist.len() - 1
    };
    let mut t = Target { b: &b, r2i: raw_to_idx(&b), he_cache: HashMap::new() };
    for (src, _, (l1, l2, ty, he)) in &as_tgt {
        let Some(mode) = t.mode(l2, he) else { continue };
        let si = nid(src);
        for j in 0..l2.len() {
            let item = json!(["t", si, l1[j] - 1, ty.get(j).copied().unwrap_or(5)]);
            if mode == "line" {
                for &i in of_raw.get(&(l2[j] as i64 - 1)).into_iter().flatten() {
                    out.entry(i).or_default().push(item.clone());
                }
            } else if let Some(i) = t.he_idx(he.get(j).map(|s| s.as_str()).unwrap_or("")) {
                out.entry(i).or_default().push(item);
            }
        }
    }
    for (src, tgt, (l1, l2, ty, he)) in &as_src {
        let (si, ti) = (nid(src), nid(tgt));
        for j in 0..l1.len() {
            for &i in of_raw.get(&(l1[j] as i64 - 1)).into_iter().flatten() {
                out.entry(i).or_default().push(json!(["s", si, ti, l2[j] - 1, ty.get(j).copied().unwrap_or(5), he.get(j).cloned().unwrap_or_default()]));
            }
        }
    }
    let by = out.into_iter().map(|(k, v)| (k.to_string(), Value::Array(v))).collect::<serde_json::Map<_, _>>();
    Ok(json!({ "n": nlist, "by": by }))
}
