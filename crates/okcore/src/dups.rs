//! The duplicates tool (reader/src/31-duplicates.js), in the engine: identical files (same size and the
//! same fingerprint of their beginning and end), and books with similar titles whose texts are compared
//! (shingles of three words). It only finds the groups; nothing on the disk is ever changed.
//! Runs in the background: `start`, then `status` until done (or `stop`).

use crate::booktext;
use crate::hebnum::{norm, strip_tags};
use anyhow::Result;
use parking_lot::Mutex;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

#[derive(Deserialize, Clone)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "DupBook"))]
pub struct Book {
    /// the book's path in the library
    pub k: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub size: f64,
    #[serde(default)]
    pub mine: bool,
    #[serde(default)]
    pub db: bool,
    #[serde(default)]
    pub ext: String,
    #[serde(default)]
    pub role: Option<String>,
    /// the library path of the book this one comments on
    #[serde(default)]
    pub target: Option<String>,
    /// where its text is: { path } on the disk, { pack, id } or { db, id, lines }
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable, type = "any"))]
    pub src: Value,
}

/// Books that are one book: their library paths (the one to keep first), why, and how alike.
#[derive(Serialize, Clone)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "DupGroup"))]
pub struct Group {
    pub items: Vec<String>,
    /// "same" (the same text), "title" (the same name), "text" (nearly the same text)
    pub kind: &'static str,
    pub sim: f64,
}

/// How the search stands: under way (`msg` says where), or done with its groups.
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "DupStatus"))]
pub struct Status {
    pub done: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub groups: Option<Vec<Group>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub stopped: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub msg: Option<String>,
}

struct Job {
    stop: AtomicBool,
    msg: Mutex<String>,
    /// the groups found, and whether the search was stopped before its end
    out: Mutex<Option<(Vec<Group>, bool)>>,
}

fn job() -> &'static Mutex<Option<Arc<Job>>> {
    static J: OnceLock<Mutex<Option<Arc<Job>>>> = OnceLock::new();
    J.get_or_init(|| Mutex::new(None))
}

pub fn start(data_dir: &std::path::Path, books: Vec<Book>) -> Result<bool> {
    if let Some(j) = job().lock().take() {
        j.stop.store(true, Ordering::SeqCst);
    }
    let j = Arc::new(Job { stop: AtomicBool::new(false), msg: Mutex::new(String::new()), out: Mutex::new(None) });
    *job().lock() = Some(j.clone());
    let dd = data_dir.to_path_buf();
    std::thread::Builder::new().name("dups".into()).spawn(move || {
        crate::platform::background_thread();
        let r = find(&dd, &books, &j);
        *j.out.lock() = Some((r, j.stop.load(Ordering::SeqCst)));
    })?;
    Ok(true)
}

pub fn status() -> Status {
    match job().lock().as_ref() {
        None => Status { done: true, groups: Some(vec![]), stopped: None, msg: None },
        Some(j) => match j.out.lock().clone() {
            Some((groups, stopped)) => Status { done: true, groups: Some(groups), stopped: Some(stopped), msg: Some(j.msg.lock().clone()) },
            None => Status { done: false, groups: None, stopped: None, msg: Some(j.msg.lock().clone()) },
        },
    }
}

pub fn stop() -> bool {
    if let Some(j) = job().lock().as_ref() {
        j.stop.store(true, Ordering::SeqCst);
    }
    true
}

const NOISE: &[&str] = &["טקסט", "מתוקן", "מתוקנת", "סופי", "סופית", "העתקה", "עותק", "חדש", "חדשה", "קובץ", "גרסה", "גירסה", "copy", "final", "new", "docx", "pdf", "txt"];

fn re(p: &'static str) -> Regex {
    Regex::new(p).unwrap()
}
fn brackets() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| re(r"\(([^)]*)\)|\[([^\]]*)\]"))
}
fn non_word() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| re(r"[^א-תa-zA-Z0-9]+"))
}

fn ulen(s: &str) -> usize {
    s.encode_utf16().count()
}
/// past the first letter, ו and י do not count (מלא/חסר)
fn loose(w: &str) -> String {
    if ulen(w) <= 2 {
        return w.to_string();
    }
    let mut it = w.chars();
    let first = it.next().unwrap();
    std::iter::once(first).chain(it.filter(|c| *c != 'ו' && *c != 'י')).collect()
}

/// the words of a title, as the duplicates tool compares them
pub fn title_toks(b: &Book) -> Vec<String> {
    let t = if b.title.is_empty() { &b.name } else { &b.title };
    let t = brackets().replace_all(t, " ");
    norm(&t)
        .split(' ')
        .filter(|w| !w.is_empty() && !NOISE.contains(w))
        .map(|w| {
            let w = if ulen(w) > 3 && w.starts_with(['ו', 'ל', 'ב', 'ה']) { w.chars().skip(1).collect::<String>() } else { w.to_string() };
            loose(&w)
        })
        .collect()
}

fn fnv(s: &str) -> u32 {
    let mut h: u32 = 2166136261;
    for c in s.encode_utf16() {
        h ^= c as u32;
        h = h.wrapping_mul(16777619);
    }
    h
}

pub struct Shingles {
    set: HashSet<u32>,
    n: usize,
}

fn final_plain(c: char) -> char {
    match c {
        'ך' => 'כ',
        'ם' => 'מ',
        'ן' => 'נ',
        'ף' => 'פ',
        'ץ' => 'צ',
        c => c,
    }
}

pub fn shingles(text: &str) -> Shingles {
    let plain = strip_tags(text);
    let words: Vec<String> = non_word().split(&plain).filter(|w| ulen(w) > 1).take(60000).map(|w| loose(&w.chars().map(final_plain).collect::<String>())).collect();
    let mut set = HashSet::new();
    for i in 0..words.len().saturating_sub(2) {
        let h = fnv(&format!("{} {} {}", words[i], words[i + 1], words[i + 2]));
        if h & 7 == 0 {
            set.insert(h);
        }
    }
    Shingles { set, n: words.len() }
}

fn sim(a: &Shingles, b: &Shingles) -> f64 {
    if a.set.is_empty() || b.set.is_empty() {
        return 0.0;
    }
    let (s, l) = if a.set.len() < b.set.len() { (&a.set, &b.set) } else { (&b.set, &a.set) };
    s.iter().filter(|h| l.contains(h)).count() as f64 / s.len() as f64
}

/// a quick fingerprint of identical files: the size, the beginning and the end
fn fingerprint(path: &str, size: u64) -> Option<String> {
    use sha2::{Digest, Sha256};
    use std::io::{Read, Seek, SeekFrom};
    let mut f = std::fs::File::open(path).ok()?;
    let mut a = vec![0u8; size.min(262144) as usize];
    f.read_exact(&mut a).ok()?;
    let from = size.saturating_sub(65536);
    f.seek(SeekFrom::Start(from)).ok()?;
    let mut b = Vec::new();
    f.read_to_end(&mut b).ok()?;
    let mut h = Sha256::new();
    h.update(&a);
    h.update(&b);
    Some(format!("{size}:{:x}", h.finalize()))
}

struct Uf {
    parent: Vec<usize>,
    seen: Vec<bool>,
    order: Vec<usize>,
}
impl Uf {
    fn touch(&mut self, x: usize) {
        if !self.seen[x] {
            self.seen[x] = true;
            self.order.push(x);
        }
    }
    fn find(&mut self, mut x: usize) -> usize {
        while self.parent[x] != x {
            self.parent[x] = self.parent[self.parent[x]];
            x = self.parent[x];
        }
        x
    }
    fn unite(&mut self, a: usize, b: usize) {
        self.touch(a);
        self.touch(b);
        let (ra, rb) = (self.find(a), self.find(b));
        if ra != rb {
            self.parent[ra] = rb;
        }
    }
}

fn find(dd: &std::path::Path, all: &[Book], j: &Job) -> Vec<Group> {
    let say = |m: String| *j.msg.lock() = m;
    let stopped = || j.stop.load(Ordering::SeqCst);
    let n = all.len();
    let mut uf = Uf { parent: (0..n).collect(), seen: vec![false; n], order: vec![] };
    let mut reasons: HashMap<(usize, usize), (&'static str, f64)> = HashMap::new();
    let disk = |b: &Book| b.src.get("path").and_then(|v| v.as_str()).map(|s| s.to_string());
    // 1) identical files
    let mut by_size: Vec<(u64, Vec<usize>)> = vec![];
    let mut si: HashMap<u64, usize> = HashMap::new();
    for (i, b) in all.iter().enumerate() {
        if !b.db && b.size > 1024.0 && disk(b).is_some() {
            let s = b.size as u64;
            match si.get(&s) {
                Some(&g) => by_size[g].1.push(i),
                None => {
                    si.insert(s, by_size.len());
                    by_size.push((s, vec![i]));
                }
            }
        }
    }
    let same: Vec<&(u64, Vec<usize>)> = by_size.iter().filter(|g| g.1.len() > 1).collect();
    for (k, (size, arr)) in same.iter().enumerate() {
        if stopped() {
            break;
        }
        let mut by_h: Vec<(String, Vec<usize>)> = vec![];
        for &i in arr {
            if let Some(h) = disk(&all[i]).and_then(|p| fingerprint(&p, *size)) {
                match by_h.iter_mut().find(|x| x.0 == h) {
                    Some(x) => x.1.push(i),
                    None => by_h.push((h, vec![i])),
                }
            }
        }
        for (_, g) in &by_h {
            for &x in &g[1..] {
                uf.unite(g[0], x);
                reasons.insert((g[0], x), ("same", 1.0));
            }
        }
        say(format!("בודק קבצים זהים… {}/{}", k + 1, same.len()));
    }
    // 2) similar titles, confirmed by comparing the text
    let toks: Vec<Vec<String>> = all
        .iter()
        .map(|b| {
            let mut seen = HashSet::new();
            title_toks(b).into_iter().filter(|w| seen.insert(w.clone())).collect()
        })
        .collect();
    let mut df: HashMap<&str, usize> = HashMap::new();
    for t in &toks {
        for w in t {
            *df.entry(w.as_str()).or_default() += 1;
        }
    }
    let mut inv: HashMap<&str, Vec<usize>> = HashMap::new();
    for (i, t) in toks.iter().enumerate() {
        for w in t {
            if ulen(w) > 1 && df[w.as_str()] <= 400 {
                inv.entry(w.as_str()).or_default().push(i);
            }
        }
    }
    let comments_on = |a: usize, b: usize| -> bool { matches!(all[a].role.as_deref(), Some("comm") | Some("trans")) && all[a].target.as_deref() == Some(all[b].k.as_str()) };
    let mut pairs: Vec<(usize, usize, f64)> = vec![];
    for (f, tf) in toks.iter().enumerate() {
        if tf.is_empty() {
            continue;
        }
        let mut cnt: Vec<(usize, usize)> = vec![];
        let mut at: HashMap<usize, usize> = HashMap::new();
        for w in tf {
            for &g in inv.get(w.as_str()).map(|v| v.as_slice()).unwrap_or(&[]) {
                if g != f && all[g].k > all[f].k {
                    match at.get(&g) {
                        Some(&p) => cnt[p].1 += 1,
                        None => {
                            at.insert(g, cnt.len());
                            cnt.push((g, 1));
                        }
                    }
                }
            }
        }
        for (g, c) in cnt {
            let un: HashSet<&String> = tf.iter().chain(toks[g].iter()).collect();
            let jac = c as f64 / un.len() as f64;
            if jac >= 0.75 && !comments_on(f, g) && !comments_on(g, f) {
                pairs.push((f, g, jac));
            }
        }
    }
    // PDFs are compared only if their text was already converted; otherwise the title decides and the group is left for review
    let mut cache: HashMap<usize, Option<Arc<Shingles>>> = HashMap::new();
    let mut sh = |i: usize| -> Option<Arc<Shingles>> {
        if let Some(x) = cache.get(&i) {
            return x.clone();
        }
        let b = &all[i];
        let text = if b.ext == "pdf" { disk(b).and_then(|p| booktext::cached(dd, &p)) } else { booktext::Src::from_args(&b.src).ok().and_then(|s| booktext::get(dd, &s).ok()).map(|t| t.text) };
        let r = text.map(|t| Arc::new(shingles(&t)));
        if cache.len() > 400 {
            cache.clear();
        }
        cache.insert(i, r.clone());
        r
    };
    let total = pairs.len();
    for (k, (f, g, jac)) in pairs.into_iter().enumerate() {
        if stopped() {
            break;
        }
        if (k + 1) % 5 == 0 {
            say(format!("משווה טקסטים של ספרים בעלי שם דומה… {}/{}", k + 1, total));
        }
        if uf.seen[f] && uf.seen[g] && uf.find(f) == uf.find(g) {
            continue;
        }
        let (a, b) = (sh(f), sh(g));
        match (a, b) {
            (Some(a), Some(b)) if a.n > 50 && b.n > 50 => {
                let s = sim(&a, &b);
                if s >= 0.5 {
                    uf.unite(f, g);
                    reasons.insert((f, g), ("text", s));
                }
            }
            _ => {
                uf.unite(f, g);
                reasons.insert((f, g), ("title", jac));
            }
        }
    }
    // groups, each in the order of which copy stays
    let mut groups: Vec<(usize, Vec<usize>)> = vec![];
    let mut gi: HashMap<usize, usize> = HashMap::new();
    for x in uf.order.clone() {
        let r = uf.find(x);
        match gi.get(&r) {
            Some(&g) => groups[g].1.push(x),
            None => {
                gi.insert(r, groups.len());
                groups.push((r, vec![x]));
            }
        }
    }
    let rank = |b: &Book| {
        (
            if b.mine {
                0
            } else if b.db {
                2
            } else {
                1
            },
            if b.ext == "pdf" { 1 } else { 0 },
        )
    };
    groups
        .into_iter()
        .filter(|(_, items)| items.len() >= 2)
        .map(|(_, mut items)| {
            items.sort_by(|&a, &b| {
                let (x, y) = (&all[a], &all[b]);
                rank(x).cmp(&rank(y)).then(y.size.partial_cmp(&x.size).unwrap_or(std::cmp::Ordering::Equal)).then(x.k.cmp(&y.k))
            });
            let (mut kind, mut s) = ("same", 1.0f64);
            for &a in &items {
                for &b in &items {
                    if let Some(&(k, v)) = reasons.get(&(a, b)) {
                        if k == "title" {
                            kind = "title";
                        } else if k == "text" && kind != "title" {
                            kind = "text";
                        }
                        s = s.min(v);
                    }
                }
            }
            Group { items: items.iter().map(|&i| all[i].k.clone()).collect(), kind, sim: s }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn titles_and_texts() {
        let b = |k: &str, t: &str| Book { k: k.into(), title: t.into(), name: t.into(), size: 0.0, mine: false, db: false, ext: "txt".into(), role: None, target: None, src: Value::Null };
        assert_eq!(title_toks(&b("a", "ספר הישר (מתוקן)")), title_toks(&b("b", "ספר הישר")));
        let t = "אלו דברים שאין להם שיעור הפאה והבכורים והראיון וגמילות חסדים ותלמוד תורה ".repeat(20);
        assert!(sim(&shingles(&t), &shingles(&t)) > 0.99);
    }
}
