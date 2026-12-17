//! Who wrote a book, and when and where: the reader's dates of the commentators (סדר הדורות) and
//! Otzaria's data of its books (author, year, places of writing and printing). The data comes with the
//! program (`data/bookmeta.json.zst`); this is the port of the reader's `dateInfo` / `metaFor`
//! (formerly `18-authors-dates.js`) and of the library page's search in Otzaria's list.

use crate::contract::{lenient, Untyped};
use crate::hebnum::norm;
use anyhow::Result;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

static DATA: &[u8] = include_bytes!("../data/bookmeta.json.zst");

/// One commentator of the list of dates.
struct Dated {
    y1: Value,
    y2: Value,
    place: String,
    group: String,
    text: String,
}

/// One book of Otzaria's list.
pub struct Meta {
    title: String,
    author: String,
    year: Value,
    comp_place: String,
    pub_place: String,
    pub_date: String,
    desc: String,
}

struct Data {
    dates: Vec<Dated>,
    by_key: HashMap<String, usize>,
    meta: Vec<Meta>,
    by_title: HashMap<String, usize>,
}

fn s(v: &Value) -> String {
    match v {
        Value::String(x) => x.clone(),
        Value::Null => String::new(),
        x => x.to_string(),
    }
}

fn data() -> &'static Data {
    static D: OnceLock<Data> = OnceLock::new();
    D.get_or_init(|| {
        let raw: Value = zstd::decode_all(DATA).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null);
        let mut d = Data { dates: vec![], by_key: HashMap::new(), meta: vec![], by_title: HashMap::new() };
        for r in raw["dates"].as_array().into_iter().flatten() {
            let k = strip_rav(&s(&r[0]));
            d.by_key.entry(k).or_insert(d.dates.len());
            d.dates.push(Dated { y1: r[1].clone(), y2: r[2].clone(), place: s(&r[3]), group: s(&r[4]), text: s(&r[5]) });
        }
        for r in raw["meta"].as_array().into_iter().flatten() {
            let m = Meta { title: s(&r[0]), author: s(&r[1]), year: r[2].clone(), comp_place: s(&r[3]), pub_place: s(&r[4]), pub_date: s(&r[5]), desc: s(&r[6]) };
            d.by_title.entry(norm(&m.title)).or_insert(d.meta.len());
            d.meta.push(m);
        }
        d
    })
}

/// `stripRav`: the name without a title of honour before it.
fn strip_rav(name: &str) -> String {
    let n = norm(name);
    for p in ["ר", "רבי", "רבינו", "רבנו", "רב", "מהר", "הרב"] {
        if let Some(rest) = n.strip_prefix(p) {
            let t = rest.trim_start_matches(char::is_whitespace);
            if t.len() < rest.len() {
                return t.trim().to_string();
            }
        }
    }
    n.trim().to_string()
}

#[rustfmt::skip] // a table laid out by hand
const ALIAS_AUTH: &[(&str, &str)] = &[
    ("רסג", "סעדיה גאון"), ("רבינו חננאל", "חננאל"), ("רשבח", "שמואל בנ חפני גאונ"), ("ראבמ", "אברהמ בנ הרמבמ"), ("ראבש", "אברהמ בנ שלמה"),
    ("ריבג", "יונה אבנ גנאח"), ("ריהל", "יהודה הלוי"), ("רמבע", "משה אבנ עזרא"), ("רזה", "זכריה הרופא"), ("ריצ גיאת", "יצחק אבנ גיאת"), ("רבנו חננאל", "חננאל"),
];

/// `tryK`: the commentator a name speaks of (or its first words do).
fn try_k(name: &str) -> Option<&'static Dated> {
    if name.is_empty() {
        return None;
    }
    let d = data();
    let mut k = strip_rav(name);
    if let Some((_, a)) = ALIAS_AUTH.iter().find(|(x, _)| *x == k) {
        k = norm(a);
    }
    if let Some(&i) = d.by_key.get(&k) {
        return Some(&d.dates[i]);
    }
    let w: Vec<&str> = k.split(' ').collect();
    for n in (1..w.len()).rev() {
        let sub = w[..n].join(" ");
        if sub.chars().count() > 2 {
            if let Some(&i) = d.by_key.get(&sub) {
                return Some(&d.dates[i]);
            }
        }
    }
    None
}

/// Cut a label at the first of these marks (with the spaces before it): `replace(/\s*[…].*$/, '')`.
fn cut_at(s: &str, marks: &[char]) -> String {
    match s.find(|c| marks.contains(&c)) {
        Some(i) => s[..i].trim_end_matches(char::is_whitespace).to_string(),
        None => s.to_string(),
    }
}

/// One book, as `dateInfo` and `metaFor` look at it (the texts are read where they are, in the request or in
/// the kept scan: a library is tens of thousands of books).
#[derive(Deserialize, Hash, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct DateFile<'a> {
    /// The commentary's label (the commentator's name), or empty.
    #[serde(borrow, default)]
    #[cfg_attr(test, ts(type = "string"))]
    pub label: Option<&'a str>,
    /// The file's name without its extension.
    #[serde(borrow, default)]
    #[cfg_attr(test, ts(type = "string"))]
    pub name: Option<&'a str>,
    #[serde(borrow, default)]
    #[cfg_attr(test, ts(type = "string"))]
    pub title: Option<&'a str>,
    /// The folders of its path, from the library's place down.
    #[serde(borrow, default)]
    #[cfg_attr(test, ts(type = "string[]"))]
    pub dirs: Option<Vec<&'a str>>,
    /// The place in `dirs` of the commentaries' folder it is in, or -1.
    #[serde(rename = "commRoot", default)]
    #[cfg_attr(test, ts(type = "number"))]
    pub comm_root: Option<i64>,
    /// The title of the book it comments on.
    #[serde(borrow, default)]
    #[cfg_attr(test, ts(type = "string | null"))]
    pub target: Option<&'a str>,
}

/// `metaFor`: Otzaria's record of a book.
fn meta_for(f: &DateFile) -> Option<&'static Meta> {
    let d = data();
    let get = |k: &str| d.by_title.get(&norm(k)).map(|&i| &d.meta[i]);
    let label = f.label.unwrap_or("");
    let title = f.title.unwrap_or("");
    let name = f.name.unwrap_or("");
    if let Some(t) = f.target {
        let lab = cut_at(label, &['–', '(']);
        return get(&format!("{lab} על {t}")).or_else(|| get(&format!("{lab} {t}")));
    }
    let tn = crate::library::tanakh_n();
    if tn.contains(&norm(title)) || tn.contains(&norm(name)) {
        return None;
    }
    get(title).or_else(|| get(name))
}

fn meta_json(m: &Meta) -> Value {
    json!({ "title": m.title, "author": m.author, "year": m.year, "compPlace": m.comp_place, "pubPlace": m.pub_place, "pubDate": m.pub_date, "desc": m.desc })
}

fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().map(|x| x != 0.0).unwrap_or(false),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

/// `dateInfo` for one book: { label, name, title, dirs, commRoot, target: title of its base book or null }.
fn date_of(f: &DateFile, m: Option<&Meta>) -> Value {
    let dated = |x: &Dated| json!({ "y1": x.y1, "y2": x.y2, "place": x.place, "group": x.group, "text": x.text });
    let label = f.label.unwrap_or("");
    let dirs: &[&str] = f.dirs.as_deref().unwrap_or(&[]);
    let root = f.comm_root.unwrap_or(-1);
    let dir = usize::try_from(root + 1).ok().and_then(|i| dirs.get(i)).copied().unwrap_or("");
    let r = try_k(label).or_else(|| try_k(&cut_at(label, &['–', '(', '·']))).or_else(|| try_k(dir));
    if let Some(x) = r {
        return dated(x);
    }
    // Friedberg's file names: "author - name"
    let name = f.name.unwrap_or("");
    if let Some(a) = friedberg_author(name) {
        if let Some(x) = try_k(a) {
            return dated(x);
        }
    }
    if let Some(m) = m {
        if truthy(&m.year) {
            let y = match &m.year {
                Value::String(x) => x.clone(),
                x => x.to_string(),
            };
            return json!({ "y1": m.year, "y2": m.year, "place": m.comp_place, "group": "", "text": if m.comp_place.is_empty() { y } else { format!("{y}, {}", m.comp_place) }, "author": m.author });
        }
        if !m.author.is_empty() {
            if let Some(x) = try_k(&m.author) {
                return dated(x);
            }
        }
    }
    Value::Null
}

/// `name.match(/^(.+?)\s+-\s+/)`: the shortest start followed by " - ".
fn friedberg_author(name: &str) -> Option<&str> {
    let b: Vec<(usize, char)> = name.char_indices().collect();
    for (k, &(i, c)) in b.iter().enumerate() {
        if k == 0 || !c.is_whitespace() {
            continue;
        }
        let mut j = k;
        while j < b.len() && b[j].1.is_whitespace() {
            j += 1;
        }
        if j < b.len() && b[j].1 == '-' && j + 1 < b.len() && b[j + 1].1.is_whitespace() {
            return Some(&name[..i]);
        }
    }
    None
}

/// `lib_dates`'s answer: for every book, [its date or null, Otzaria's record or null].
pub fn dates<'a>(files: impl Iterator<Item = DateFile<'a>>) -> Value {
    Value::Array(
        files
            .map(|f| {
                let m = meta_for(&f);
                json!([date_of(&f, m), m.map(meta_json)])
            })
            .collect(),
    )
}

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "MetaFindArgs"))]
pub struct FindArgs {
    /// Words of the title, in their normal form: all of them are in the book's title.
    #[serde(default, deserialize_with = "lenient::texts")]
    #[cfg_attr(test, ts(optional = nullable))]
    tt: Option<Vec<String>>,
    /// Words of the author's name, the same way.
    #[serde(default, deserialize_with = "lenient::texts")]
    #[cfg_attr(test, ts(optional = nullable))]
    at: Option<Vec<String>>,
    /// The first and the last year.
    #[serde(default, deserialize_with = "lenient::float")]
    #[cfg_attr(test, ts(optional = nullable))]
    y1: Option<f64>,
    #[serde(default, deserialize_with = "lenient::float")]
    #[cfg_attr(test, ts(optional = nullable))]
    y2: Option<f64>,
    /// Normal titles to leave out (the books the library has).
    #[serde(default, deserialize_with = "lenient::texts")]
    #[cfg_attr(test, ts(optional = nullable))]
    have: Option<Vec<String>>,
    /// How many books at most (100).
    #[serde(default, deserialize_with = "lenient::uint")]
    #[cfg_attr(test, ts(optional = nullable))]
    limit: Option<u64>,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "MetaFound"))]
pub struct Found {
    /// The size of Otzaria's list.
    count: usize,
    /// The books found (none without a word of a title or of an author), each Otzaria's record of it.
    list: Vec<Untyped>,
}

/// `meta_find`: books of Otzaria's list by words of the title and of the author, and by years.
pub(crate) fn find(_: &std::path::Path, a: FindArgs) -> Result<Found> {
    let d = data();
    let (tt, at) = (a.tt.unwrap_or_default(), a.at.unwrap_or_default());
    let have = a.have.unwrap_or_default();
    let have: std::collections::HashSet<&str> = have.iter().map(|w| w.as_str()).collect();
    let (y1, y2) = (a.y1, a.y2);
    let limit = a.limit.unwrap_or(100) as usize;
    let mut list = vec![];
    if !tt.is_empty() || !at.is_empty() {
        for m in &d.meta {
            let nt = norm(&m.title);
            if have.contains(nt.as_str()) || !tt.iter().all(|w| nt.contains(w.as_str())) {
                continue;
            }
            if !at.is_empty() {
                let na = norm(&m.author);
                if !at.iter().all(|w| na.contains(w.as_str())) {
                    continue;
                }
            }
            let y = if truthy(&m.year) { m.year.as_f64().or_else(|| m.year.as_str().and_then(|x| x.parse().ok())) } else { None };
            if y1.is_some_and(|v| !y.is_some_and(|y| y >= v)) || y2.is_some_and(|v| !y.is_some_and(|y| y <= v)) {
                continue;
            }
            list.push(Untyped(meta_json(m)));
            if list.len() >= limit {
                break;
            }
        }
    }
    Ok(Found { count: d.meta.len(), list })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_data_comes_with_the_program() {
        let d = data();
        assert!(d.dates.len() > 150, "{}", d.dates.len());
        assert!(d.meta.len() > 8000, "{}", d.meta.len());
    }

    #[test]
    fn dates_of_commentators_and_books() {
        let files = json!([
            { "label": "רמב״ן", "name": "רמב״ן על בראשית", "title": "רמב״ן על בראשית", "dirs": ["ספרייה"], "commRoot": -1, "target": "בראשית" },
            { "label": "", "name": "בראשית", "title": "בראשית", "dirs": [], "commRoot": -1, "target": null },
            { "label": "", "name": "יום-טוב ליפמן הלר - ספר", "title": "", "dirs": [], "commRoot": -1, "target": null },
        ]);
        let r = dates(Vec::<DateFile>::deserialize(&files).unwrap().into_iter());
        assert!(r[0][0]["y1"].is_number(), "{r}");
        assert!(r[1][0].is_null() && r[1][1].is_null(), "{r}");
        assert_eq!(friedberg_author("יום-טוב ליפמן הלר - ספר"), Some("יום-טוב ליפמן הלר"));
        assert_eq!(friedberg_author("ספר-אחד"), None);
        assert_eq!(strip_rav("רבי עקיבא"), "עקיבא");
        assert_eq!(strip_rav("רמבן"), "רמבנ");
    }

    #[test]
    fn otzarias_list_is_searched_by_title_and_author() {
        let r = crate::contract::run(find, std::path::Path::new(""), &json!({ "tt": ["דברי", "חמודות"], "at": [], "limit": 5 })).unwrap();
        assert!(r["count"].as_u64().unwrap() > 8000);
        assert!(r["list"].as_array().unwrap().iter().any(|m| m["author"].as_str().unwrap_or("").contains("הלר")), "{r}");
    }
}
