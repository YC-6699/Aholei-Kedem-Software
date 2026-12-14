//! The library's own order, kept as rules and applied to a pack after every build (`packtool order`).
//!
//! A pack is rebuilt from its source (Otzaria, …) at every update, so an arrangement made by hand would
//! be lost; the rules say what to change, by the source's own names, and are applied again each time.
//! One rules file serves every pack: categories are joined by their paths across packs, so a rule that
//! names a category or a book another pack holds is simply not used here.
//!
//! ```json
//! { "cats":  [ { "from": ["תנ״ך"], "to": ["מקרא"] } ],          // a category (and all under it) moves / is renamed;
//!                                                                //   "to" = its parent's path dissolves it into the parent
//!   "books": [ { "work": "otzaria:123", "to": ["מקרא", "תורה"], "title": "…" } ],
//!   "order": [ { "path": ["מקרא"], "seq": ["c:תורה", "w:otzaria:123"] },        // this order; others after it
//!              { "path": ["מוסר", "אחרונים"], "alpha": true, "first": [], "last": [] } ],  // by name, books and folders together
//!   "bold":  [ ["מקרא", "תורה"] ] }
//! ```
//!
//! Folders and books of one category share one order (`ord`): without a rule the folders come first, in
//! the source's order, then the books. An alphabetical category is marked in the pack's meta
//! (`cat_flags`); its children are put in order when the packs are joined (`okpack::catalog`), since
//! books of several packs meet there.

use anyhow::{bail, Result};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;

/// `ord` of the children an alphabetical category does not place first or last: they are sorted by name
/// when the packs are joined.
pub const ALPHA_MID: i64 = 1_000_000_000;
const AFTER_SEQ: i64 = 500_000_000;
const BOOKS_FROM: i64 = 1_000_000;

/// The key children of an alphabetical category are sorted by: without titles (רבי, ספרי, כתבי …)
/// and without quotes, dashes and brackets.
pub fn alpha_key(t: &str) -> String {
    let mut s = t.trim();
    for p in ["רבי ", "רבינו ", "רבנו ", "ר' ", "ר׳ ", "הרב ", "ספרי ", "כתבי "] {
        if let Some(r) = s.strip_prefix(p) {
            s = r;
            break;
        }
    }
    let cleaned: String = s.chars().filter(|c| !"״\"׳'-–(),.:".contains(*c)).collect();
    cleaned.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn strs(v: &Value) -> Vec<String> {
    v.as_array().into_iter().flatten().filter_map(|x| x.as_str().map(str::to_string)).collect()
}

/// Applies the rules to a pack, in place. Returns what was done (and which rules found nothing here).
pub fn apply(pack: &Path, rules: &Value) -> Result<Value> {
    let mut conn = Connection::open(pack)?;
    let tx = conn.transaction()?;
    // ---- the source's tree
    let cats: Vec<(i64, Option<i64>, String, i64, Option<String>)> = {
        let mut st = tx.prepare("SELECT id, parent, title, ord, description FROM category")?;
        let v = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))?.collect::<rusqlite::Result<_>>()?;
        v
    };
    let by_id: HashMap<i64, usize> = cats.iter().enumerate().map(|(i, c)| (c.0, i)).collect();
    let src_path = |mut id: Option<i64>| -> Vec<String> {
        let mut out = vec![];
        let mut n = 0;
        while let Some(i) = id {
            let Some(&k) = by_id.get(&i) else { break };
            out.insert(0, cats[k].2.clone());
            id = cats[k].1;
            n += 1;
            if n > 60 {
                break;
            }
        }
        out
    };
    let books: Vec<(i64, String, String, Option<i64>, i64, String)> = {
        let mut st = tx.prepare("SELECT id, work, title, category, ord, meta FROM book")?;
        let v = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))?.collect::<rusqlite::Result<_>>()?;
        v
    };
    // ---- where every category goes: the longest "from" that starts its path
    let moves: Vec<(Vec<String>, Vec<String>)> = rules["cats"].as_array().into_iter().flatten().map(|m| (strs(&m["from"]), strs(&m["to"]))).filter(|(f, _)| !f.is_empty()).collect();
    let mut used_moves: HashSet<usize> = HashSet::new();
    let mut map_path = |p: &[String]| -> Vec<String> {
        let mut best: Option<usize> = None;
        for (i, (f, _)) in moves.iter().enumerate() {
            if f.len() <= p.len() && p[..f.len()] == f[..] && best.map_or(true, |b| moves[b].0.len() < f.len()) {
                best = Some(i);
            }
        }
        match best {
            Some(i) => {
                used_moves.insert(i);
                let mut out = moves[i].1.clone();
                out.extend_from_slice(&p[moves[i].0.len()..]);
                out
            }
            None => p.to_vec(),
        }
    };
    // source order of each category (for children without a rule)
    let mut cat_src_ord: HashMap<Vec<String>, (i64, String)> = HashMap::new();
    let mut final_cats: Vec<Vec<String>> = vec![];
    for c in &cats {
        let mut p = src_path(c.1);
        p.push(c.2.clone());
        let f = map_path(&p);
        cat_src_ord.entry(f.clone()).or_insert((c.3, c.2.clone()));
        final_cats.push(f);
    }
    let book_rules: HashMap<String, &Value> = rules["books"].as_array().into_iter().flatten().filter_map(|b| Some((b["work"].as_str()?.to_string(), b))).collect();
    let mut moved_books = 0;
    let mut renamed = 0;
    // (book id, final path, title, source ord, meta)
    let mut placed: Vec<(i64, String, Vec<String>, String, i64, String)> = vec![];
    for b in &books {
        let mut path = map_path(&src_path(b.3));
        let mut title = b.2.clone();
        let mut meta = b.5.clone();
        if let Some(r) = book_rules.get(&b.1) {
            if r.get("to").is_some() {
                path = strs(&r["to"]);
                moved_books += 1;
            }
            if let Some(t) = r["title"].as_str() {
                if t != title {
                    // the source's title stays an alias: names written in other books still find it
                    let mut m: serde_json::Map<String, Value> = serde_json::from_str(&meta).unwrap_or_default();
                    let mut al = strs(m.get("aliases").unwrap_or(&json!([])));
                    if !al.contains(&title) {
                        al.push(title.clone());
                    }
                    m.insert("aliases".into(), json!(al));
                    meta = Value::Object(m).to_string();
                    title = t.to_string();
                    renamed += 1;
                }
            }
        }
        placed.push((b.0, b.1.clone(), path, title, b.4, meta));
    }
    // ---- the new tree: every path that holds a book, with its ancestors
    let mut need: HashSet<Vec<String>> = HashSet::new();
    for b in &placed {
        for i in 1..=b.2.len() {
            need.insert(b.2[..i].to_vec());
        }
    }
    // ids: a category keeps its id if it is the first to reach its final path
    let mut ids: HashMap<Vec<String>, i64> = HashMap::new();
    let mut next = cats.iter().map(|c| c.0).max().unwrap_or(0) + 1;
    for (c, f) in cats.iter().zip(&final_cats) {
        if need.contains(f) && !ids.contains_key(f) {
            ids.insert(f.clone(), c.0);
        }
    }
    let mut paths: Vec<Vec<String>> = need.iter().cloned().collect();
    paths.sort_by_key(|p| p.len());
    for p in &paths {
        if !ids.contains_key(p) {
            ids.insert(p.clone(), next);
            next += 1;
        }
    }
    // ---- order of every category's children, folders and books together
    let mut kids: BTreeMap<Vec<String>, (Vec<Vec<String>>, Vec<usize>)> = BTreeMap::new();
    for p in &paths {
        kids.entry(p[..p.len() - 1].to_vec()).or_default().0.push(p.clone());
    }
    for (i, b) in placed.iter().enumerate() {
        kids.entry(b.2.clone()).or_default().1.push(i);
    }
    let order_rules: HashMap<Vec<String>, &Value> = rules["order"].as_array().into_iter().flatten().map(|o| (strs(&o["path"]), o)).collect();
    let mut cat_ord: HashMap<Vec<String>, i64> = HashMap::new();
    let mut book_ord: HashMap<usize, i64> = HashMap::new();
    let mut flags: BTreeMap<String, Value> = BTreeMap::new();
    let pkey = |p: &[String]| p.join("\u{1f}");
    for (parent, (cs, bs)) in &kids {
        let mut cs = cs.clone();
        cs.sort_by(|a, b| {
            let (oa, ta) = cat_src_ord.get(a).cloned().unwrap_or((i64::MAX / 4, a.last().cloned().unwrap_or_default()));
            let (ob, tb) = cat_src_ord.get(b).cloned().unwrap_or((i64::MAX / 4, b.last().cloned().unwrap_or_default()));
            oa.cmp(&ob).then(ta.cmp(&tb))
        });
        let mut bs = bs.clone();
        bs.sort_by(|&a, &b| placed[a].4.cmp(&placed[b].4).then(placed[a].3.cmp(&placed[b].3)));
        let key_of_cat = |p: &Vec<String>| format!("c:{}", p.last().cloned().unwrap_or_default());
        let key_of_book = |i: usize| format!("w:{}", placed[i].1);
        match order_rules.get(parent) {
            Some(r) if r["alpha"].as_bool() == Some(true) => {
                let first = strs(&r["first"]);
                let last = strs(&r["last"]);
                let place = |k: &str| -> i64 {
                    if let Some(i) = first.iter().position(|x| x == k) {
                        i as i64
                    } else if let Some(i) = last.iter().position(|x| x == k) {
                        ALPHA_MID * 2 + i as i64
                    } else {
                        ALPHA_MID
                    }
                };
                for c in &cs {
                    cat_ord.insert(c.clone(), place(&key_of_cat(c)));
                }
                for &b in &bs {
                    book_ord.insert(b, place(&key_of_book(b)));
                }
                flags.entry(pkey(parent)).or_insert_with(|| json!({}))["alpha"] = json!(1);
            }
            Some(r) => {
                let seq = strs(&r["seq"]);
                let pos: HashMap<&str, i64> = seq.iter().enumerate().map(|(i, k)| (k.as_str(), i as i64 * 10)).collect();
                let mut n = 0;
                for c in &cs {
                    let o = pos.get(key_of_cat(c).as_str()).copied().unwrap_or_else(|| {
                        n += 1;
                        AFTER_SEQ + n
                    });
                    cat_ord.insert(c.clone(), o);
                }
                for &b in &bs {
                    let o = pos.get(key_of_book(b).as_str()).copied().unwrap_or_else(|| {
                        n += 1;
                        AFTER_SEQ + n
                    });
                    book_ord.insert(b, o);
                }
            }
            None => {
                // the source's own order, folders first (books of other packs meet them in the same scale)
                for c in &cs {
                    cat_ord.insert(c.clone(), cat_src_ord.get(c).map(|x| x.0).unwrap_or(0).clamp(0, BOOKS_FROM - 1));
                }
                for &b in &bs {
                    book_ord.insert(b, BOOKS_FROM + placed[b].4.clamp(0, AFTER_SEQ - BOOKS_FROM - 1));
                }
            }
        }
    }
    for b in rules["bold"].as_array().into_iter().flatten() {
        let p = strs(b);
        if need.contains(&p) {
            flags.entry(pkey(&p)).or_insert_with(|| json!({}))["bold"] = json!(1);
        }
    }
    // ---- write it back
    tx.execute("DELETE FROM category", [])?;
    let desc: HashMap<Vec<String>, Option<String>> = cats.iter().zip(&final_cats).filter(|(c, _)| c.4.is_some()).map(|(c, f)| (f.clone(), c.4.clone())).collect();
    for p in &paths {
        let parent = if p.len() > 1 { Some(ids[&p[..p.len() - 1].to_vec()]) } else { None };
        tx.execute(
            "INSERT INTO category (id, parent, title, ord, description) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![ids[p], parent, p.last().unwrap(), cat_ord.get(p).copied().unwrap_or(0), desc.get(p).cloned().flatten()],
        )?;
    }
    for (i, b) in placed.iter().enumerate() {
        let cat = if b.2.is_empty() { None } else { Some(ids[&b.2]) };
        tx.execute("UPDATE book SET category = ?1, ord = ?2, title = ?3, meta = ?4 WHERE id = ?5", params![cat, book_ord.get(&i).copied().unwrap_or(0), b.3, b.5, b.0])?;
    }
    let fl: Vec<Value> = flags.iter().map(|(k, v)| {
        let mut o = v.clone();
        o["path"] = json!(k.split('\u{1f}').collect::<Vec<_>>());
        o
    }).collect();
    if fl.is_empty() {
        tx.execute("DELETE FROM pack WHERE key = 'cat_flags'", [])?;
    } else {
        tx.execute("INSERT OR REPLACE INTO pack (key, value) VALUES ('cat_flags', ?1)", params![Value::Array(fl).to_string()])?;
    }
    let bh = crate::okpack::books_hash_of(&tx, "main")?;
    tx.execute("INSERT OR REPLACE INTO pack (key, value) VALUES ('books_hash', ?1)", params![bh])?;
    tx.commit()?;
    if conn.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))? != "ok" {
        bail!("the pack is damaged after the order was applied");
    }
    let unused: Vec<Value> = moves.iter().enumerate().filter(|(i, _)| !used_moves.contains(i)).map(|(_, (f, _))| json!(f)).collect();
    Ok(json!({ "categories": paths.len(), "moved_categories": used_moves.len(), "moved_books": moved_books, "renamed_books": renamed,
               "flags": flags.len(), "rules_not_here": unused.len(), "books_hash": bh }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::okpack::{self, OtzariaSource, PackMeta};

    /// two packs, one rules file: moves, a dissolved folder, a renamed book, an explicit mixed order,
    /// an alphabetical folder whose books come from both packs, bold; and an update of the ordered pack
    #[test]
    fn rules_order_two_packs_as_one_library() {
        let dir = tempfile::tempdir().unwrap();
        let make = |name: &str, files: &[&str], prio: i64| {
            let books = dir.path().join(name);
            for f in files {
                let p = books.join(f);
                std::fs::create_dir_all(p.parent().unwrap()).unwrap();
                std::fs::write(&p, format!("<h1>{f}</h1>\nשורה\n")).unwrap();
            }
            let out = dir.path().join(format!("{name}.okpack"));
            okpack::build_from_otzaria(&OtzariaSource { books, metadata: None, work_prefix: name.into(), source: "t".into(), license: "t".into() }, &out, PackMeta { id: name.into(), priority: prio, ..Default::default() }).unwrap();
            out
        };
        let a = make("a", &["תנך/תורה/בראשית.txt", "תנך/ראשונים/רשי.txt", "מוסר/אחרונים/מסילת ישרים.txt", "מוסר/אחרונים/ספרי רבי ישראל/אור ישראל.txt", "קבלה/ספר הזהר.txt", "שונות/ישן/כלבו.txt"], 10);
        let b = make("b", &["מוסר/אחרונים/אורחות צדיקים.txt", "מוסר/אחרונים/תומר דבורה.txt"], 20);
        let a_before = dir.path().join("a0.okpack");
        std::fs::copy(&a, &a_before).unwrap();
        let rules = json!({
            "cats": [ { "from": ["תנך"], "to": ["מקרא"] }, { "from": ["שונות", "ישן"], "to": ["שונות"] } ],
            "books": [ { "work": "a:קבלה/ספר הזהר", "title": "ספר הזוהר" } ],
            "order": [ { "path": ["מקרא"], "seq": ["c:ראשונים", "c:תורה"] },
                       { "path": ["מוסר", "אחרונים"], "alpha": true, "first": ["w:a:מוסר/אחרונים/מסילת ישרים"], "last": [] } ],
            "bold": [ ["מקרא", "תורה"] ]
        });
        apply(&a, &rules).unwrap();
        apply(&b, &rules).unwrap();
        let cat = okpack::catalog(&[a.to_string_lossy().to_string(), b.to_string_lossy().to_string()]).unwrap();
        let books = cat["books"].as_array().unwrap();
        let book = |t: &str| books.iter().find(|x| x["title"] == t).unwrap_or_else(|| panic!("{t}"));
        assert_eq!(book("בראשית")["path"], json!(["מקרא", "תורה"]));
        assert_eq!(book("כלבו")["path"], json!(["שונות"]));
        assert_eq!(book("ספר הזוהר")["path"], json!(["קבלה"]));
        let cats = cat["cats"].as_array().unwrap();
        let c = |p: Value| cats.iter().find(|x| x["path"] == p).unwrap_or_else(|| panic!("{p}"));
        assert!(c(json!(["מקרא", "ראשונים"]))["ord"].as_i64() < c(json!(["מקרא", "תורה"]))["ord"].as_i64());
        assert_eq!(c(json!(["מקרא", "תורה"]))["bold"], json!(true));
        assert!(!cats.iter().any(|x| x["path"] == json!(["שונות", "ישן"])));
        // מסילת ישרים first; then by name, books of both packs and the folder together (ספרי רבי ישראל → ישראל)
        let mut kids: Vec<(i64, String)> = books.iter().filter(|x| x["path"] == json!(["מוסר", "אחרונים"])).map(|x| (x["ord"].as_i64().unwrap(), x["title"].as_str().unwrap().to_string())).collect();
        kids.push((c(json!(["מוסר", "אחרונים", "ספרי רבי ישראל"]))["ord"].as_i64().unwrap(), "ספרי רבי ישראל".into()));
        kids.sort();
        let names: Vec<&str> = kids.iter().map(|k| k.1.as_str()).collect();
        assert_eq!(names, ["מסילת ישרים", "אורחות צדיקים", "ספרי רבי ישראל", "תומר דבורה"]);
        // the old title is kept as an alias
        let meta: String = Connection::open(&a).unwrap().query_row("SELECT meta FROM book WHERE title = 'ספר הזוהר'", [], |r| r.get(0)).unwrap();
        assert!(meta.contains("ספר הזהר"));
        // an update from the pack before the order to the ordered pack carries the order, and applies
        let d = dir.path().join("a.okdelta");
        okpack::diff(&a_before, &a, &d).unwrap();
        let out = dir.path().join("a2.okpack");
        okpack::apply_delta(&a_before, &d, &out).unwrap();
        assert_eq!(okpack::version_info(&out).unwrap()["books_hash"], okpack::version_info(&a).unwrap()["books_hash"]);
        assert_ne!(okpack::version_info(&a_before).unwrap()["books_hash"], okpack::version_info(&a).unwrap()["books_hash"]);
    }

    /// where an ordered pack and a pack without the library's order meet in one folder, one list:
    /// folders by name, then books by name; books named for tractates in the order of the Talmud
    #[test]
    fn packs_that_meet_in_a_folder_make_one_list() {
        let dir = tempfile::tempdir().unwrap();
        let make = |name: &str, files: &[&str], prio: i64| {
            let books = dir.path().join(name);
            for f in files {
                let p = books.join(f);
                std::fs::create_dir_all(p.parent().unwrap()).unwrap();
                std::fs::write(&p, format!("<h1>{f}</h1>\nשורה\n")).unwrap();
            }
            let out = dir.path().join(format!("{name}.okpack"));
            okpack::build_from_otzaria(&OtzariaSource { books, metadata: None, work_prefix: name.into(), source: "t".into(), license: "t".into() }, &out, PackMeta { id: name.into(), priority: prio, ..Default::default() }).unwrap();
            out
        };
        let a = make("a", &["הלכה/מחברי זמננו/שמירת שבת כהלכתה - א.txt", "הלכה/מחברי זמננו/קיצור ילקוט יוסף/א.txt", "גמרא/פני יהושע/פני יהושע על שבת.txt", "גמרא/פני יהושע/פני יהושע על ברכות.txt", "מוסר/מסילת ישרים.txt", "מוסר/תומר דבורה.txt"], 10);
        let b = make("b", &["מוסר/אורחות צדיקים.txt", "מוסר/נתיבות/א.txt", "הלכה/מחברי זמננו/אוצר הלכות רבית.txt", "הלכה/מחברי זמננו/ארחות שבת/א.txt", "גמרא/פני יהושע/פני יהושע על בבא קמא.txt", "גמרא/פני יהושע/פני יהושע על פסחים.txt"], 20);
        // the library's order is applied to the first pack only (as to the open packs, not to a private one)
        apply(&a, &json!({ "bold": [["מוסר"]], "order": [{ "path": ["מוסר"], "alpha": true, "first": [], "last": [] }] })).unwrap();
        let cat = okpack::catalog(&[a.to_string_lossy().to_string(), b.to_string_lossy().to_string()]).unwrap();
        let list = |path: Value| {
            let mut kids: Vec<(i64, String)> = cat["books"].as_array().unwrap().iter().filter(|x| x["path"] == path).map(|x| (x["ord"].as_i64().unwrap(), x["title"].as_str().unwrap().to_string())).collect();
            let depth = path.as_array().unwrap().len();
            for c in cat["cats"].as_array().unwrap() {
                let p = c["path"].as_array().unwrap();
                if p.len() == depth + 1 && Value::Array(p[..depth].to_vec()) == path {
                    kids.push((c["ord"].as_i64().unwrap(), format!("[{}]", p[depth].as_str().unwrap())));
                }
            }
            kids.sort();
            kids.into_iter().map(|k| k.1).collect::<Vec<_>>()
        };
        assert_eq!(list(json!(["הלכה", "מחברי זמננו"])), ["[ארחות שבת]", "[קיצור ילקוט יוסף]", "אוצר הלכות רבית", "שמירת שבת כהלכתה - א"]);
        assert_eq!(list(json!(["גמרא", "פני יהושע"])), ["פני יהושע על ברכות", "פני יהושע על שבת", "פני יהושע על פסחים", "פני יהושע על בבא קמא"]);
        // a folder ordered by name (alpha): books and folders together, the private pack's too
        assert_eq!(list(json!(["מוסר"])), ["אורחות צדיקים", "מסילת ישרים", "[נתיבות]", "תומר דבורה"]);
        assert_eq!(super::super::okpack::canon_rank_for_test("רמב״ן על שיר השירים"), super::super::okpack::canon_rank_for_test("שיר השירים"));
    }

}
