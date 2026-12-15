//! The line links that the installed book packs carry (Otzaria's ~7 million, the extra books' own), served
//! in the very form of Otzaria's links folder (`otzlinks`), so the library, the commentaries on their base
//! texts and "מצוטט ב…" use them exactly as they use an Otzaria folder.
//!
//! The window names this source `@packs` followed by the packs' paths, one a line, where it would name the
//! Otzaria folder (`DESK.otzDir`, `33-desktop.js`). A pair is (commentary, base text) by the books' titles,
//! as Otzaria's files are: a pack built from Otzaria's database keeps its commentary links from the base text
//! to the commentary (the database's own direction), so those are turned round — by the pack's relations
//! where it has them, else by its direction — and every other pack keeps the direction of its source's files.
//! Pairs of the same titles in two packs are not joined (their lines would not fit each other): the one with
//! more links serves.

use crate::otzlinks::PairLists;
use anyhow::Result;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;

pub const PREFIX: &str = "@packs";

pub fn is_packs(dir: &str) -> bool {
    dir.starts_with(PREFIX)
}

fn paths(dir: &str) -> Vec<String> {
    dir.lines().skip(1).map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect()
}

/// A kind of link as the reader's OTZ_TYPES: commentary, targum, source, footnotes, reference, other.
pub fn class(kind: &str) -> u8 {
    match kind {
        "commentary" | "super_commentary" | "explication" => 0,
        "targum" | "translation" => 1,
        "source" | "quotation" | "midrash" | "mishnah_in_talmud" | "law" | "sifrei_mitzvot" | "liturgy" => 2,
        "footnotes" => 3,
        "reference" | "linker" | "ein_mishpat" | "mesorat_hashas" => 4,
        _ => 5,
    }
}

struct Pair {
    /// titles, by their number in `Index::titles`
    src: u32,
    tgt: u32,
    n: i64,
    comm: i64,
    targ: i64,
    pack: usize,
    /// (from_book, to_book, turned round: the commentary is to_book)
    parts: Vec<(i64, i64, bool)>,
    /// links to another pack's book: (from_book, the title its source gave the other book)
    out: Vec<(i64, String)>,
}

struct Index {
    key: String,
    paths: Vec<String>,
    /// every title once, and its normalised form's number in `norms`
    titles: Vec<(String, u32)>,
    norms: HashMap<String, u32>,
    pairs: Vec<Pair>,
    by_src: HashMap<u32, Vec<(u32, u32)>>,
    by_tgt: HashMap<u32, Vec<u32>>,
    links: i64,
    built: u64,
}

static INDEX: Mutex<Option<Arc<Index>>> = Mutex::new(None);

fn sig(paths: &[String]) -> String {
    paths
        .iter()
        .map(|p| {
            let m = std::fs::metadata(p).ok();
            let t = m.as_ref().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
            format!("{p}|{}|{t}", m.map(|m| m.len()).unwrap_or(0))
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn index(dir: &str) -> Result<Arc<Index>> {
    let paths = paths(dir);
    let exact = crate::libscan::exact();
    let key = format!("{}\n{exact}", sig(&paths));
    if let Some(ix) = &*INDEX.lock() {
        if ix.key == key {
            return Ok(ix.clone());
        }
    }
    let mut titles: Vec<(String, u32)> = vec![];
    let mut tid: HashMap<String, u32> = HashMap::new();
    let mut norms: HashMap<String, u32> = HashMap::new();
    let mut intern = |s: &str| -> u32 {
        if let Some(&i) = tid.get(s) {
            return i;
        }
        let nn = norms.len() as u32;
        let n = *norms.entry(crate::hebnum::norm(s)).or_insert(nn);
        titles.push((s.to_string(), n));
        tid.insert(s.to_string(), titles.len() as u32 - 1);
        titles.len() as u32 - 1
    };
    let mut all: Vec<Pair> = vec![];
    // a title as a book of a pack is called now, also by its source's old title (okorder's aliases): (pack, title)
    let mut called: HashMap<String, (usize, u32)> = HashMap::new();
    let mut outs: Vec<(usize, i64, u32, Value)> = vec![];
    // with the setting "more exact texts" (`libscan::EXACT`), a book another pack's book replaces is shown
    // with that book's text: its own line links count other lines, so they are left out
    let cats: Vec<Option<Value>> = paths.iter().map(|p| crate::okpack::open(p).ok()).collect();
    let replaced: HashSet<&str> = if exact {
        let works: HashSet<&str> = cats.iter().flatten().flat_map(|c| c["books"].as_array().into_iter().flatten()).filter_map(|b| b["work"].as_str()).collect();
        cats.iter().flatten().flat_map(|c| c["books"].as_array().into_iter().flatten()).filter_map(|b| b["replaces"].as_str()).filter(|w| works.contains(w)).collect()
    } else {
        HashSet::new()
    };
    for (pi, path) in paths.iter().enumerate() {
        let Some(cat) = &cats[pi] else { continue };
        let gone: HashSet<i64> = cat["books"].as_array().into_iter().flatten().filter(|b| b["work"].as_str().is_some_and(|w| replaced.contains(w))).filter_map(|b| b["id"].as_i64()).collect();
        let ids: HashMap<i64, u32> = cat["books"].as_array().into_iter().flatten().filter_map(|b| Some((b["id"].as_i64()?, intern(b["title"].as_str()?)))).collect();
        for b in cat["books"].as_array().into_iter().flatten() {
            let (Some(id), Some(tt)) = (b["id"].as_i64(), b["title"].as_str()) else { continue };
            let ti = ids[&id];
            called.entry(crate::hebnum::norm(tt)).or_insert((pi, ti));
            for a in b["aliases"].as_array().into_iter().flatten().filter_map(|a| a.as_str()) {
                called.entry(crate::hebnum::norm(a)).or_insert((pi, ti));
            }
        }
        for (from, v) in crate::okpack::links_out(path).unwrap_or_default() {
            if gone.contains(&from) {
                continue;
            }
            if let Some(&src) = ids.get(&from) {
                outs.push((pi, from, src, v));
            }
        }
        let rels: HashSet<(i64, i64)> = crate::okpack::relations(path)?
            .as_array()
            .into_iter()
            .flatten()
            .filter(|r| matches!(r[1].as_str(), Some("base" | "targum")))
            .filter_map(|r| Some((r[0].as_i64()?, r[2].as_i64()?)))
            .collect();
        let db_order = !rels.is_empty();
        let mut here: HashMap<(u32, u32), usize> = HashMap::new();
        for r in crate::okpack::link_pairs(path)?.as_array().into_iter().flatten() {
            let (Some(from), Some(to), Some(kind), Some(n)) = (r[0].as_i64(), r[1].as_i64(), r[2].as_str(), r[3].as_i64()) else { continue };
            if gone.contains(&from) || gone.contains(&to) {
                continue;
            }
            let (Some(&tf), Some(&tt)) = (ids.get(&from), ids.get(&to)) else { continue };
            let c = class(kind);
            let turn = c <= 1
                && if rels.contains(&(to, from)) {
                    true
                } else if rels.contains(&(from, to)) {
                    false
                } else {
                    db_order
                };
            let (src, tgt) = if turn { (tt, tf) } else { (tf, tt) };
            if src == tgt {
                continue;
            }
            let i = *here.entry((src, tgt)).or_insert_with(|| {
                all.push(Pair { src, tgt, n: 0, comm: 0, targ: 0, pack: pi, parts: vec![], out: vec![] });
                all.len() - 1
            });
            let p = &mut all[i];
            p.n += n;
            if c == 0 {
                p.comm += n;
            } else if c == 1 {
                p.targ += n;
            }
            if !p.parts.contains(&(from, to, turn)) {
                p.parts.push((from, to, turn));
            }
        }
    }
    // links to another pack's books, by the title they bear there now
    let mut here: HashMap<(usize, u32, u32), usize> = HashMap::new();
    for (pi, from, src, v) in outs {
        for x in v.as_array().into_iter().flatten() {
            let (Some(name), Some(kind)) = (x[0].as_str(), x[1].as_str()) else { continue };
            let Some(&(tp, tgt)) = called.get(&crate::hebnum::norm(name)) else { continue };
            if tp == pi || tgt == src {
                continue;
            }
            let n = (x[2].as_array().map(|a| a.len()).unwrap_or(0) / 2) as i64;
            let c = class(kind);
            let i = *here.entry((pi, src, tgt)).or_insert_with(|| {
                all.push(Pair { src, tgt, n: 0, comm: 0, targ: 0, pack: pi, parts: vec![], out: vec![] });
                all.len() - 1
            });
            let p = &mut all[i];
            p.n += n;
            if c == 0 {
                p.comm += n;
            } else if c == 1 {
                p.targ += n;
            }
            if !p.out.iter().any(|(f, t)| *f == from && t == name) {
                p.out.push((from, name.to_string()));
            }
        }
    }
    // the same titles in two packs: the pair with more links serves
    let mut best: HashMap<(u32, u32), usize> = HashMap::new();
    for (i, p) in all.iter().enumerate() {
        let k = (titles[p.src as usize].1, titles[p.tgt as usize].1);
        match best.get(&k) {
            Some(&j) if all[j].n >= p.n => {}
            _ => {
                best.insert(k, i);
            }
        }
    }
    let mut keep: Vec<usize> = best.into_values().collect();
    keep.sort();
    let mut slot: Vec<Option<Pair>> = all.into_iter().map(Some).collect();
    let pairs: Vec<Pair> = keep.into_iter().filter_map(|i| slot[i].take()).collect();
    let mut by_src: HashMap<u32, Vec<(u32, u32)>> = HashMap::new();
    let mut by_tgt: HashMap<u32, Vec<u32>> = HashMap::new();
    for (i, p) in pairs.iter().enumerate() {
        let (ns, nt) = (titles[p.src as usize].1, titles[p.tgt as usize].1);
        by_src.entry(ns).or_default().push((nt, i as u32));
        by_tgt.entry(nt).or_default().push(i as u32);
    }
    let links = pairs.iter().map(|p| p.n).sum();
    let built = {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        key.hash(&mut h);
        h.finish() >> 12
    };
    let ix = Arc::new(Index { key, paths, titles, norms, pairs, by_src, by_tgt, links, built });
    *INDEX.lock() = Some(ix.clone());
    Ok(ix)
}

impl Index {
    fn t(&self, i: u32) -> &str {
        &self.titles[i as usize].0
    }
    fn n(&self, name: &str) -> Option<u32> {
        self.norms.get(&crate::hebnum::norm(name)).copied()
    }
}

fn lists(ix: &Index, p: &Pair) -> Result<PairLists> {
    let (mut l1, mut l2, mut ty, mut he) = (vec![], vec![], vec![], vec![]);
    let path = &ix.paths[p.pack];
    for &(from, to, turn) in &p.parts {
        for (kind, rows) in crate::okpack::pair_lines(path, from, to)? {
            let c = class(&kind);
            for (a, b) in rows {
                let (x, y) = if turn { (b, a) } else { (a, b) };
                l1.push(x as i32 + 1);
                l2.push(y as i32 + 1);
                ty.push(c);
                he.push(String::new());
            }
        }
    }
    out_lists(path, p, &mut l1, &mut l2, &mut ty, &mut he)?;
    Ok((l1, l2, ty, he))
}

/// A pair's links to another pack's book, kept with the commentary (`links_out`), added to its lists.
fn out_lists(path: &str, p: &Pair, l1: &mut Vec<i32>, l2: &mut Vec<i32>, ty: &mut Vec<u8>, he: &mut Vec<String>) -> Result<()> {
    for (from, name) in &p.out {
        let v = crate::okpack::book_extra(path, *from, "links_out")?;
        for x in v.as_array().into_iter().flatten().filter(|x| x[0].as_str() == Some(name.as_str())) {
            let c = class(x[1].as_str().unwrap_or(""));
            let l: Vec<i64> = x[2].as_array().into_iter().flatten().filter_map(|n| n.as_i64()).collect();
            for w in l.chunks(2).filter(|w| w.len() == 2) {
                l1.push(w[0] as i32 + 1);
                l2.push(w[1] as i32 + 1);
                ty.push(c);
                he.push(String::new());
            }
        }
    }
    Ok(())
}

/// As `otzlinks::summary`: one row per pair of books, [src, tgt, links, commentary-like, targum, daf].
pub fn summary(dir: &str) -> Result<Value> {
    let ix = index(dir)?;
    let rows: Vec<Value> = ix.pairs.iter().map(|p| json!([ix.t(p.src), ix.t(p.tgt), p.n, p.comm, p.targ, false])).collect();
    Ok(json!({ "pairs": rows, "files": ix.paths.len(), "links": ix.links, "built": ix.built }))
}

/// The summary the window keeps (OTZ.pairs): only pairs that are mostly commentary or translation (as
/// `library::otz_candidates` counts them), with the number of links of all the pairs.
pub fn summary_for_window(dir: &str) -> Result<Value> {
    let ix = index(dir)?;
    let rows: Vec<Value> = ix.pairs.iter().filter(|p| p.n >= 3 && (p.comm + p.targ) as f64 / p.n as f64 >= 0.6).map(|p| json!([ix.t(p.src), ix.t(p.tgt), p.n, p.comm, p.targ, false])).collect();
    Ok(json!({ "pairs": rows, "files": ix.paths.len(), "links": ix.links, "built": ix.built }))
}

/// As `otzlinks::pairs`.
pub fn pairs(dir: &str, keys: &[(String, String)]) -> Result<Value> {
    let ix = index(dir)?;
    let mut out = vec![];
    for (src, tgt) in keys {
        let p = match (ix.n(src), ix.n(tgt)) {
            (Some(s), Some(nt)) => ix.by_src.get(&s).and_then(|v| v.iter().find(|(t, _)| *t == nt)).map(|(_, i)| &ix.pairs[*i as usize]),
            _ => None,
        };
        let (l1, l2, ty, he) = match p {
            Some(p) => lists(&ix, p)?,
            None => Default::default(),
        };
        out.push(json!({ "src": src, "tgt": tgt, "l1": l1, "l2": l2, "ty": ty, "he": he }));
    }
    Ok(Value::Array(out))
}

/// As `otzlinks::pair_for`.
pub fn pair_for(dir: &str, src_names: &[&str], tgt_names: &[&str]) -> Result<Option<PairLists>> {
    let ix = index(dir)?;
    let Some(by) = src_names.iter().find_map(|n| ix.n(n).and_then(|k| ix.by_src.get(&k))) else { return Ok(None) };
    let Some(i) = tgt_names.iter().find_map(|n| {
        let k = ix.n(n)?;
        by.iter().find(|(t, _)| *t == k).map(|(_, i)| *i)
    }) else {
        return Ok(None);
    };
    Ok(Some(lists(&ix, &ix.pairs[i as usize])?))
}

/// As `otzlinks::pairs_touching`: every pair's links read at once, by the book's numbers in its packs.
pub fn pairs_touching(dir: &str, book_names: &[&str]) -> Result<(Vec<(String, String, PairLists)>, Vec<(String, String, PairLists)>)> {
    let ix = index(dir)?;
    let norms: Vec<u32> = book_names.iter().filter_map(|n| ix.n(n)).collect();
    let tgt: Vec<usize> = norms.iter().find_map(|n| ix.by_tgt.get(n)).map(|v| v.iter().map(|&i| i as usize).collect()).unwrap_or_default();
    let src: Vec<usize> = norms.iter().find_map(|n| ix.by_src.get(n)).map(|v| v.iter().map(|(_, i)| *i as usize).collect()).unwrap_or_default();
    // the book's own numbers in each pack: the base side of the pairs on it, the commentary side of its own
    let mut centre: HashMap<usize, HashSet<i64>> = HashMap::new();
    for &i in &tgt {
        let p = &ix.pairs[i];
        for &(f, t, turn) in &p.parts {
            centre.entry(p.pack).or_default().insert(if turn { f } else { t });
        }
    }
    for &i in &src {
        let p = &ix.pairs[i];
        for &(f, t, turn) in &p.parts {
            centre.entry(p.pack).or_default().insert(if turn { t } else { f });
        }
    }
    let mut rows: HashMap<(usize, i64, i64), Vec<(u8, Vec<(i64, i64)>)>> = HashMap::new();
    for (pack, ids) in &centre {
        let ids: Vec<i64> = ids.iter().copied().collect();
        for (f, t, kind, l) in crate::okpack::lines_touching(&ix.paths[*pack], &ids)? {
            rows.entry((*pack, f, t)).or_default().push((class(&kind), l));
        }
    }
    let lists_of = |p: &Pair| -> PairLists {
        let (mut l1, mut l2, mut ty, mut he) = (vec![], vec![], vec![], vec![]);
        for &(f, t, turn) in &p.parts {
            for (c, l) in rows.get(&(p.pack, f, t)).into_iter().flatten() {
                for &(a, b) in l {
                    let (x, y) = if turn { (b, a) } else { (a, b) };
                    l1.push(x as i32 + 1);
                    l2.push(y as i32 + 1);
                    ty.push(*c);
                    he.push(String::new());
                }
            }
        }
        let _ = out_lists(&ix.paths[p.pack], p, &mut l1, &mut l2, &mut ty, &mut he);
        (l1, l2, ty, he)
    };
    let named = |i: usize| (ix.t(ix.pairs[i].src).to_string(), ix.t(ix.pairs[i].tgt).to_string(), lists_of(&ix.pairs[i]));
    let as_tgt = tgt.iter().map(|&i| named(i)).collect();
    let as_src = src.iter().map(|&i| named(i)).collect();
    Ok((as_tgt, as_src))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_packs_links_serve_as_otzarias() {
        let dir = tempfile::tempdir().unwrap();
        let books = dir.path().join("ספרים");
        let f = books.join("תנך");
        std::fs::create_dir_all(&f).unwrap();
        std::fs::write(f.join("ספר.txt"), "<h1>ספר</h1>\n<h2>פרק א</h2>\nא\nב\nג\n").unwrap();
        std::fs::write(f.join("פירוש.txt"), "<h1>פירוש</h1>\nעל א\nעל ג\n").unwrap();
        std::fs::write(f.join("פירוש_links.json"), r#"[{"line_index_1":2,"line_index_2":3,"path_2":"ספר.txt","Conection Type":"commentary"},{"line_index_1":3,"line_index_2":5,"path_2":"ספר.txt","Conection Type":"commentary"}]"#).unwrap();
        let out = dir.path().join("o.okpack");
        crate::okpack::build_from_otzaria(&crate::okpack::OtzariaSource { books, metadata: None, work_prefix: "x".into(), source: "t".into(), license: "t".into() }, &out, crate::okpack::PackMeta { id: "o".into(), ..Default::default() }).unwrap();
        let d = format!("{PREFIX}\n{}", out.to_string_lossy());
        let s = summary(&d).unwrap();
        assert_eq!(s["pairs"], json!([["פירוש", "ספר", 2, 2, 0, false]]));
        assert_eq!(summary_for_window(&d).unwrap()["pairs"].as_array().unwrap().len(), 0); // under 3 links
        let (l1, l2, ty, _) = pair_for(&d, &["פירוש"], &["ספר"]).unwrap().unwrap();
        assert_eq!((l1, l2, ty), (vec![2, 3], vec![3, 5], vec![0, 0]));
        let (as_tgt, as_src) = pairs_touching(&d, &["ספר"]).unwrap();
        assert_eq!((as_tgt.len(), as_src.len()), (1, 0));
        assert_eq!(as_tgt[0].2 .1, vec![3, 5]);
        // the same answers through otzlinks, as the window asks
        let p = crate::otzlinks::pairs(&d, dir.path(), &[("פירוש".into(), "ספר".into())]).unwrap();
        assert_eq!(p[0]["l1"], json!([2, 3]));

        // a second pack whose book links to the first pack's book (kept with it as links_out)
        let books2 = dir.path().join("ספרים2");
        let g = books2.join("מפרשים");
        std::fs::create_dir_all(&g).unwrap();
        std::fs::write(g.join("ביאור.txt"), "<h1>ביאור</h1>\nלפסוק ב\n").unwrap();
        std::fs::write(g.join("ביאור_links.json"), r#"[{"line_index_1":2,"line_index_2":4,"path_2":"ספר.txt","Conection Type":"commentary"},{"line_index_1":2,"line_index_2":1,"path_2":"הערות על ביאור.txt","Conection Type":"footnotes"}]"#).unwrap();
        let out2 = dir.path().join("e.okpack");
        crate::okpack::build_from_otzaria(&crate::okpack::OtzariaSource { books: books2, metadata: None, work_prefix: "e".into(), source: "t".into(), license: "t".into() }, &out2, crate::okpack::PackMeta { id: "e".into(), ..Default::default() }).unwrap();
        let d2 = format!("{d}\n{}", out2.to_string_lossy());
        let (l1, l2, _, _) = pair_for(&d2, &["ביאור"], &["ספר"]).unwrap().unwrap();
        assert_eq!((l1, l2), (vec![2], vec![4]));
        let (as_tgt, _) = pairs_touching(&d2, &["ספר"]).unwrap();
        assert_eq!(as_tgt.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(), vec!["פירוש", "ביאור"]);
        let lo = crate::okpack::links_out(&out2.to_string_lossy()).unwrap();
        assert_eq!(lo[0].1, json!([["ספר", "commentary", [1, 3]]]));
    }
}
