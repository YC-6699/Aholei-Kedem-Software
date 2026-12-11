//! Comparing texts word by word and paragraph by paragraph (reader/src/07-excel-synopsis.js,
//! 15-alignment.js): the Excel files of the Friedberg synopsis, aligning the words of every witness to
//! the first one, and aligning the paragraphs of a source and its translation.

use crate::booktext::{zip_entry, Tree};
use crate::hebnum::{js_space, strip_all_marks};
use anyhow::{anyhow, Result};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

fn ulen(s: &str) -> usize {
    s.encode_utf16().count()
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
fn loose(s: String) -> String {
    if ulen(&s) <= 2 {
        return s;
    }
    let mut it = s.chars();
    let f = it.next().unwrap();
    std::iter::once(f).chain(it.filter(|c| *c != 'ו' && *c != 'י')).collect()
}
/// the reader's synN: Hebrew letters only, no final forms
fn syn_n(w: &str) -> String {
    strip_all_marks(w).chars().filter(|c| ('א'..='ת').contains(c)).map(final_plain).collect()
}

// ---------------------------------------------------------------- Excel

/// The sheets of an xlsx file: [{ name, rows: [[cell, …], …] }] (empty places are null).
pub fn read_xlsx(path: &str) -> Result<Value> {
    let buf = std::fs::read(path)?;
    let wb = Tree::parse(&zip_entry(&buf, "xl/workbook.xml")?.ok_or_else(|| anyhow!("לא קובץ Excel"))?)?;
    let rels = Tree::parse(&zip_entry(&buf, "xl/_rels/workbook.xml.rels")?.unwrap_or_else(|| "<r/>".into()))?;
    let by = |t: &Tree, name: &str| {
        let mut v = vec![];
        t.desc(0, &|n| n.local == name, &mut v);
        v
    };
    let mut rel: HashMap<String, String> = HashMap::new();
    for r in by(&rels, "Relationship") {
        if let (Some(id), Some(t)) = (rels.attr(r, "Id"), rels.attr(r, "Target")) {
            rel.insert(id.to_string(), t.to_string());
        }
    }
    let text_of = |t: &Tree, n: usize| {
        let mut s = String::new();
        t.text_content(n, &mut s);
        s
    };
    let shared: Vec<String> = match zip_entry(&buf, "xl/sharedStrings.xml")? {
        Some(x) => {
            let t = Tree::parse(&x)?;
            by(&t, "si")
                .into_iter()
                .map(|si| {
                    let mut ts = vec![];
                    t.desc(si, &|n| n.local == "t", &mut ts);
                    ts.into_iter().map(|x| text_of(&t, x)).collect::<String>()
                })
                .collect()
        }
        None => vec![],
    };
    let col_idx = |r: &str| -> i64 {
        let mut n: i64 = 0;
        for c in r.chars().filter(|c| !c.is_ascii_digit()) {
            n = n * 26 + c as i64 - 64;
        }
        n - 1
    };
    let mut sheets = vec![];
    for sh in by(&wb, "sheet") {
        let rid = wb.attr(sh, "r:id").or_else(|| wb.nodes[sh].attrs.iter().find(|(k, _)| k.ends_with(":id")).map(|(_, v)| v.as_str())).unwrap_or("");
        let mut target = rel.get(rid).cloned().unwrap_or_default();
        target = target.trim_start_matches('/').to_string();
        if !target.starts_with("xl/") {
            target = format!("xl/{target}");
        }
        let Some(sx) = zip_entry(&buf, &target)? else { continue };
        let d = Tree::parse(&sx)?;
        let mut rows: Vec<Vec<Value>> = vec![];
        for r in by(&d, "row") {
            let Some(ri) = d.attr(r, "r").and_then(|v| v.trim().parse::<usize>().ok()).filter(|&v| v > 0) else { continue };
            let ri = ri - 1;
            if rows.len() <= ri {
                rows.resize(ri + 1, vec![]);
            }
            let mut row: Vec<Value> = vec![];
            let mut cells = vec![];
            d.desc(r, &|n| n.local == "c", &mut cells);
            for c in cells {
                let t = d.attr(c, "t");
                let v = d.first(c, &|n| n.local == "v");
                let val = match t {
                    Some("s") => v.and_then(|v| text_of(&d, v).trim().parse::<usize>().ok()).and_then(|i| shared.get(i).cloned()).unwrap_or_default(),
                    Some("inlineStr") => {
                        let mut ts = vec![];
                        d.desc(c, &|n| n.local == "t", &mut ts);
                        ts.into_iter().map(|x| text_of(&d, x)).collect()
                    }
                    _ => v.map(|v| text_of(&d, v)).unwrap_or_default(),
                };
                let ci = col_idx(d.attr(c, "r").unwrap_or(""));
                if ci < 0 {
                    continue;
                }
                let ci = ci as usize;
                if row.len() <= ci {
                    row.resize(ci + 1, Value::Null);
                }
                row[ci] = json!(val);
            }
            rows[ri] = row;
        }
        sheets.push(json!({ "name": wb.attr(sh, "name").unwrap_or(""), "rows": rows }));
    }
    Ok(json!(sheets))
}

// ---------------------------------------------------------------- words of the witnesses

fn ws_words(t: &str) -> Vec<&str> {
    t.split(js_space).filter(|w| !w.is_empty()).collect()
}

/// The reader's alignRows: the words of every witness under the words of the first one.
pub fn align_rows(texts: &[String]) -> Value {
    let Some(base_idx) = texts.iter().position(|t| !t.is_empty()) else { return Value::Null };
    let base = ws_words(&texts[base_idx]);
    let nb: Vec<String> = base.iter().map(|w| loose(syn_n(w))).collect();
    let n = nb.len();
    let mut cols: Vec<Vec<String>> = vec![vec![String::new(); texts.len()]; n];
    let mut extra: Vec<Vec<Vec<String>>> = vec![vec![vec![]; texts.len()]; n];
    if n == 0 {
        return json!({ "cols": cols, "extra": extra, "baseIdx": base_idx });
    }
    for (j, t) in texts.iter().enumerate() {
        let w = ws_words(t);
        if w.is_empty() {
            continue;
        }
        let nw: Vec<String> = w.iter().map(|x| loose(syn_n(x))).collect();
        let m = nw.len();
        if n * m > 600000 {
            for (i, x) in w.iter().enumerate() {
                if i < n {
                    cols[i][j] = x.to_string();
                }
            }
            continue;
        }
        let mut dp = vec![vec![0u16; m + 1]; n + 1];
        for i in (0..n).rev() {
            for k in (0..m).rev() {
                dp[i][k] = if nb[i] == nw[k] { dp[i + 1][k + 1] + 1 } else { dp[i + 1][k].max(dp[i][k + 1]) };
            }
        }
        let (mut i, mut k) = (0, 0);
        while i < n && k < m {
            if nb[i] == nw[k] {
                cols[i][j] = w[k].to_string();
                i += 1;
                k += 1;
            } else if dp[i + 1][k] > dp[i][k + 1] {
                i += 1;
            } else if dp[i][k + 1] > dp[i + 1][k] {
                extra[i.saturating_sub(1)][j].push(w[k].to_string());
                k += 1;
            } else {
                cols[i][j] = w[k].to_string();
                i += 1;
                k += 1;
            }
        }
        while k < m {
            extra[n - 1][j].push(w[k].to_string());
            k += 1;
        }
    }
    json!({ "cols": cols, "extra": extra, "baseIdx": base_idx })
}

// ---------------------------------------------------------------- paragraphs

#[derive(Deserialize)]
pub struct Par {
    pub text: String,
    #[serde(default)]
    pub mtext: bool,
}

/// the reader's idxWords → looseW(normW(…)): the words of a paragraph, for comparing
fn par_words(s: &str) -> HashSet<String> {
    let t: String = strip_all_marks(s).chars().filter(|c| !matches!(c, '"' | '\'' | '׳' | '״' | '`')).collect();
    t.split(|c: char| !('א'..='ת').contains(&c)).filter(|w| ulen(w) >= 2).map(|w| loose(w.chars().map(final_plain).collect())).filter(|w| ulen(w) > 1).collect()
}

/// The reader's alignParagraphs: rows of [paragraphs of A, paragraphs of B], as [[from, to), [from, to)] index ranges.
pub fn align_pars(a: &[Par], b: &[Par]) -> Vec<[[usize; 2]; 2]> {
    let ta: Vec<HashSet<String>> = a.iter().map(|x| par_words(&x.text)).collect();
    let tb: Vec<HashSet<String>> = b.iter().map(|x| par_words(&x.text)).collect();
    let la: Vec<f64> = a.iter().map(|x| (ulen(&x.text) + 1) as f64).collect();
    let lb: Vec<f64> = b.iter().map(|x| (ulen(&x.text) + 1) as f64).collect();
    let sum_nm = |l: &[f64], p: &[Par]| l.iter().zip(p).fold(0.0, |s, (v, x)| s + if x.mtext { 0.0 } else { *v });
    let r_all = (sum_nm(&la, a) + 1.0) / (sum_nm(&lb, b) + 1.0);
    fn union(t: &[HashSet<String>], i: usize, n: usize) -> HashSet<&String> {
        t[i..i + n].iter().flatten().collect()
    }
    let sum = |l: &[f64], i: usize, n: usize| l[i..i + n].iter().fold(0.0, |s, v| s + v);
    let score = |i: usize, n: usize, j: usize, m: usize| -> f64 {
        let (ua, ub) = (union(&ta, i, n), union(&tb, j, m));
        let inter = ua.iter().filter(|w| ub.contains(*w)).count() as f64;
        let lex = inter / (ua.len().min(ub.len()).max(1) as f64).sqrt();
        let r = (sum(&la, i, n) / sum(&lb, j, m)) / r_all;
        let lp = -(r.ln().abs());
        let mut mt: i64 = 0;
        for k in i..i + n {
            if a[k].mtext {
                mt += 1;
            }
        }
        for k in j..j + m {
            if b[k].mtext {
                mt -= 1;
            }
        }
        lex * 2.0 + lp * 1.5 - (mt.abs() as f64) * 1.5 - ((n + m - 2) as f64) * 0.08 + 0.5
    };
    const GAP: f64 = -0.9;
    let (n, m) = (a.len(), b.len());
    let mut dp = vec![vec![f64::NEG_INFINITY; m + 1]; n + 1];
    let mut bk = vec![vec![(0usize, 0usize); m + 1]; n + 1];
    dp[0][0] = 0.0;
    let mut moves: Vec<(usize, usize)> = vec![(1, 0), (0, 1), (1, 1), (2, 2), (2, 3), (3, 2)];
    for k in 2..=7 {
        moves.push((k, 1));
        moves.push((1, k));
    }
    for i in 0..=n {
        for j in 0..=m {
            if dp[i][j] == f64::NEG_INFINITY {
                continue;
            }
            for &(x, y) in &moves {
                let (i2, j2) = (i + x, j + y);
                if i2 > n || j2 > m {
                    continue;
                }
                let s = dp[i][j]
                    + if x == 0 || y == 0 {
                        GAP * (x + y) as f64 + if x > 0 { if a[i].mtext { 0.6 } else { 0.0 } } else if b[j].mtext { 0.6 } else { 0.0 }
                    } else {
                        score(i, x, j, y)
                    };
                if s > dp[i2][j2] {
                    dp[i2][j2] = s;
                    bk[i2][j2] = (x, y);
                }
            }
        }
    }
    let mut rows = vec![];
    let (mut i, mut j) = (n, m);
    while i > 0 || j > 0 {
        let (x, y) = bk[i][j];
        rows.push([[i - x, i], [j - y, j]]);
        i -= x;
        j -= y;
    }
    rows.reverse();
    rows
}

pub fn align_rows_many(a: &Value) -> Result<Value> {
    let sets: Vec<Vec<String>> = serde_json::from_value(a.get("sets").cloned().unwrap_or_default())?;
    Ok(json!(sets.iter().map(|t| align_rows(t)).collect::<Vec<_>>()))
}

pub fn align_pars_many(a: &Value) -> Result<Value> {
    let pairs: Vec<(Vec<Par>, Vec<Par>)> = serde_json::from_value(a.get("pairs").cloned().unwrap_or_default())?;
    Ok(json!(pairs.iter().map(|(x, y)| align_pars(x, y)).collect::<Vec<_>>()))
}

// ---------------------------------------------------------------- comparing two texts word by word

/// the reader's cmpNorm: Hebrew letters and digits only, no final forms; full spelling loosened when asked
fn cmp_norm(w: &str, plene: bool) -> String {
    let s: String = strip_all_marks(w).chars().filter(|c| ('א'..='ת').contains(c) || c.is_ascii_digit()).map(final_plain).collect();
    if plene {
        loose(s)
    } else {
        s
    }
}

/// The reader's diffWords: the two texts with the words only in the first in <del>, only in the second in <ins>.
pub fn diff_words(a: &str, b: &str, ignore: bool, plene: bool) -> (String, String, bool) {
    use crate::rsearch::esc;
    let wa = ws_words(a);
    let wb = ws_words(b);
    let norm = |w: &&str| if ignore { cmp_norm(w, plene) } else { w.to_string() };
    let na: Vec<String> = wa.iter().map(norm).collect();
    let nb: Vec<String> = wb.iter().map(norm).collect();
    let (n, m) = (wa.len(), wb.len());
    if n * m > 400000 {
        let j = |v: &[&str]| v.iter().map(|w| esc(w)).collect::<Vec<_>>().join(" ");
        return (j(&wa), j(&wb), false);
    }
    let mut dp = vec![vec![0u16; m + 1]; n + 1];
    for i in (0..n).rev() {
        for k in (0..m).rev() {
            dp[i][k] = if na[i] == nb[k] { dp[i + 1][k + 1] + 1 } else { dp[i + 1][k].max(dp[i][k + 1]) };
        }
    }
    let (mut oa, mut ob) = (vec![], vec![]);
    let (mut i, mut k, mut diff) = (0, 0, 0);
    while i < n && k < m {
        if na[i] == nb[k] {
            oa.push(esc(wa[i]));
            ob.push(esc(wb[k]));
            i += 1;
            k += 1;
        } else if dp[i + 1][k] >= dp[i][k + 1] {
            oa.push(format!("<del>{}</del>", esc(wa[i])));
            i += 1;
            diff += 1;
        } else {
            ob.push(format!("<ins>{}</ins>", esc(wb[k])));
            k += 1;
            diff += 1;
        }
    }
    for w in &wa[i..] {
        oa.push(format!("<del>{}</del>", esc(w)));
        diff += 1;
    }
    for w in &wb[k..] {
        ob.push(format!("<ins>{}</ins>", esc(w)));
        diff += 1;
    }
    (oa.join(" "), ob.join(" "), diff == 0)
}

/// `diff_words`: { pairs: [[a, b], …], ignore, plene } → [[a, b, same], …]
pub fn diff_many(a: &Value) -> Result<Value> {
    let pairs: Vec<(String, String)> = serde_json::from_value(a.get("pairs").cloned().unwrap_or_default())?;
    let ignore = a.get("ignore").and_then(|v| v.as_bool()).unwrap_or(false);
    let plene = a.get("plene").and_then(|v| v.as_bool()).unwrap_or(false);
    Ok(json!(pairs.iter().map(|(x, y)| { let (p, q, s) = diff_words(x, y, ignore, plene); json!([p, q, s]) }).collect::<Vec<_>>()))
}
