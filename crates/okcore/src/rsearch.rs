//! The reader's library search, word for word as the reader has always matched (reader/src/13-search-engine.js):
//! prefixes, full/defective spelling (מלא/חסר), suffixes, alternatives (א | ב, א או ב), wildcards (* ?),
//! words that must not appear, the distance between the words and their order, and the search for
//! parallels (a pasted passage). The index (corpus.rs) finds the lines that can match; this decides.

use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

pub const PREFIXES: &[&str] =
    &["ו", "ה", "ב", "כ", "ל", "מ", "ש", "וה", "וב", "וכ", "ול", "ומ", "וש", "שה", "שב", "שכ", "של", "שמ", "מה", "לה", "כה", "בה", "ושה", "ושב", "ושל", "ומה", "וכש", "כש", "לכש", "ולכש", "דה", "ד", "וד", "ודה", "א"];
pub const SUFFIXES: &[&str] =
    &["ים", "ות", "ה", "ת", "ו", "י", "ך", "ם", "ן", "נו", "כם", "כן", "הם", "הן", "יה", "יו", "יך", "ינו", "יכם", "יהם", "יהן", "תי", "תם", "תן", "ני", "ית", "יות", "ין", "א", "יא", "ותיו", "ותיה", "ותינו", "ותיהם"];

fn len(s: &str) -> usize {
    s.chars().count()
}

/// The reader's normW: niqqud and cantillation out (the maqaf becomes a space), no quotes, no final letters.
pub fn norm_w(w: &str) -> String {
    w.chars()
        .filter_map(|c| match c {
            '\u{05BE}' => Some(' '),
            '\u{0591}'..='\u{05C7}' => None,
            '"' | '\'' | '׳' | '״' | '`' => None,
            'ך' => Some('כ'),
            'ם' => Some('מ'),
            'ן' => Some('נ'),
            'ף' => Some('פ'),
            'ץ' => Some('צ'),
            c => Some(c),
        })
        .collect()
}

/// The reader's looseW: past the first letter, ו and י do not count (מלא/חסר).
pub fn loose_w(w: &str) -> String {
    let mut it = w.chars();
    if len(w) <= 2 {
        return w.to_string();
    }
    let first = it.next().unwrap();
    std::iter::once(first).chain(it.filter(|c| *c != 'ו' && *c != 'י')).collect()
}

fn strip_tags(s: &str) -> String {
    tags().replace_all(s, "").into_owned()
}
fn tags() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r"<[^>]*>").unwrap())
}
/// footnotes out, as the reader does it: first the notes, then the note marks
fn without_notes(line: &str) -> String {
    static N: OnceLock<Regex> = OnceLock::new();
    static S: OnceLock<Regex> = OnceLock::new();
    let a = N.get_or_init(|| Regex::new(r#"(?s)<i class="footnote">.*?</i>"#).unwrap()).replace_all(line, "");
    S.get_or_init(|| Regex::new(r"(?s)<sup.*?</sup>").unwrap()).replace_all(&a, "").into_owned()
}
fn alt_split() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r"\s*\|\s*|\s+או\s+").unwrap())
}
/// the reader's word: Hebrew block letters and marks, Latin letters, digits and quotes
fn word_char(c: char) -> bool {
    matches!(c, '\u{0590}'..='\u{05FF}' | 'a'..='z' | 'A'..='Z' | '0'..='9' | '"' | '\'')
}
pub fn esc(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => o.push_str("&amp;"),
            '<' => o.push_str("&lt;"),
            '>' => o.push_str("&gt;"),
            '"' => o.push_str("&quot;"),
            '\'' => o.push_str("&#39;"),
            c => o.push(c),
        }
    }
    o
}

/// A word of a search: its text (alternatives apart by | or או; * = any letters, ? = one letter), and what is
/// allowed on it: prefixes, full or defective spelling, endings.
#[derive(Deserialize, Serialize, Clone, Debug, Default)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "SearchTerm"))]
pub struct TermIn {
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<bool>"))]
    pub pre: bool,
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<bool>"))]
    pub plene: bool,
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<bool>"))]
    pub suf: bool,
}

enum Alt {
    Word { a: String, core: String },
    Pattern(Regex),
}

/// One search word with its alternatives, as the reader's makeTermMatcher.
pub struct Term {
    pub alts: Vec<String>,
    m: Vec<Alt>,
    pre: bool,
    plene: bool,
    pub suf: bool,
    memo: RefCell<HashMap<String, bool>>,
}

impl Term {
    pub fn new(t: &TermIn) -> Term {
        let alts: Vec<String> = alt_split().split(&t.text).map(|x| norm_w(x.trim())).filter(|x| !x.is_empty()).collect();
        let m = alts
            .iter()
            .map(|a| {
                if a.contains('*') || a.contains('?') {
                    let mut re = String::from("^");
                    if t.pre {
                        re.push_str(&format!("(?:{})?", PREFIXES.join("|")));
                    }
                    for c in a.chars() {
                        match c {
                            '*' => re.push_str("[א-ת]*"),
                            '?' => re.push_str("[א-ת]"),
                            c => re.push_str(&regex::escape(&c.to_string())),
                        }
                    }
                    if t.suf {
                        re.push_str(&format!("(?:{})?", SUFFIXES.join("|")));
                    }
                    re.push('$');
                    Alt::Pattern(Regex::new(&re).unwrap_or_else(|_| Regex::new("^$").unwrap()))
                } else {
                    Alt::Word { a: a.clone(), core: if t.plene { loose_w(a) } else { a.clone() } }
                }
            })
            .collect();
        Term { alts, m, pre: t.pre, plene: t.plene, suf: t.suf, memo: RefCell::new(HashMap::new()) }
    }
    pub fn has_wildcard(&self) -> bool {
        self.alts.iter().any(|a| a.contains('*') || a.contains('?'))
    }
    fn test_alt(&self, alt: &Alt, w: &str) -> bool {
        match alt {
            Alt::Pattern(re) => re.is_match(w),
            Alt::Word { a, core } => {
                let wl = len(w);
                let mut cands: Vec<&str> = vec![w];
                if self.pre {
                    for p in PREFIXES {
                        if wl > len(p) + 1 && w.starts_with(p) {
                            cands.push(&w[p.len()..]);
                        }
                    }
                }
                let ends_ht = a.ends_with('ה') || a.ends_with('ת');
                let a_cut: Option<&str> = if self.suf && ends_ht { a.char_indices().last().map(|(i, _)| &a[..i]) } else { None };
                for c in cands {
                    let cl = len(c);
                    let mut forms: Vec<&str> = vec![c];
                    if self.suf {
                        for s in SUFFIXES {
                            if cl > len(s) + 1 && c.ends_with(s) {
                                forms.push(&c[..c.len() - s.len()]);
                            }
                        }
                    }
                    for fm in forms {
                        let same = if self.plene { loose_w(fm) == *core } else { fm == core };
                        if same {
                            return true;
                        }
                        if let Some(cut) = a_cut {
                            if fm == cut {
                                return true;
                            }
                        }
                    }
                }
                false
            }
        }
    }
    /// Is this (normalised) word one of the term's forms?
    pub fn test(&self, w: &str) -> bool {
        if let Some(r) = self.memo.borrow().get(w) {
            return *r;
        }
        let r = self.m.iter().any(|alt| self.test_alt(alt, w));
        let mut memo = self.memo.borrow_mut();
        if memo.len() < 300_000 {
            memo.insert(w.to_string(), r);
        }
        r
    }
}

/// The reader's proximity(): one place per word, all within `dist` words of each other (in order, if asked).
pub fn proximity(pos: &[Vec<usize>], dist: usize, order: bool) -> Option<Vec<usize>> {
    let n = pos.len();
    if n == 1 {
        return Some(vec![pos[0][0]]);
    }
    struct Best {
        span: i64,
        pick: Option<Vec<usize>>,
    }
    fn rec(i: usize, picked: &mut Vec<usize>, pos: &[Vec<usize>], dist: usize, order: bool, best: &mut Best) {
        let n = pos.len();
        if best.span == 0 {
            return;
        }
        if i == n {
            let mn = *picked.iter().min().unwrap() as i64;
            let mx = *picked.iter().max().unwrap() as i64;
            let span = mx - mn - (n as i64 - 1);
            let uniq: HashSet<&usize> = picked.iter().collect();
            if span <= (dist * (n - 1)) as i64 && span < best.span && uniq.len() == n {
                best.span = span;
                best.pick = Some(picked.clone());
            }
            return;
        }
        for &p in &pos[i] {
            if order && i > 0 && p <= picked[i - 1] {
                continue;
            }
            if !picked.is_empty() && (p as i64 - picked[0] as i64).unsigned_abs() as usize > (dist + 1) * n {
                continue;
            }
            picked.push(p);
            rec(i + 1, picked, pos, dist, order, best);
            picked.pop();
            if pos[i].len() > 30 && best.pick.is_some() {
                break;
            }
        }
    }
    let mut best = Best { span: i64::MAX, pick: None };
    rec(0, &mut Vec::new(), pos, dist, order, &mut best);
    best.pick
}

/// A search in the books, as the search form makes it.
#[derive(Deserialize, Serialize, Clone, Debug, Default)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "SearchQuery"))]
pub struct QueryIn {
    /// 'par' = lines like the passage `par` (parallels); any other = the words of `terms`.
    #[serde(default)]
    pub mode: String,
    #[serde(default)]
    pub terms: Vec<TermIn>,
    /// Words that must not be in the line.
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<String>"))]
    pub not: String,
    /// All the words within so many words of each other ([`proximity`]).
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<usize>"))]
    pub dist: usize,
    /// The words in the order they were typed.
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<bool>"))]
    pub order: bool,
    /// The lines' notes are searched too.
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<bool>"))]
    pub notes: bool,
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<String>"))]
    pub par: String,
}

/// A search, ready to test lines.
pub struct Search {
    pub q: QueryIn,
    pub terms: Vec<Term>,
    not: Vec<Term>,
    /// parallels: the passage's words and its pairs of neighbouring words
    pub par_words: Vec<String>,
    par_big: HashSet<String>,
    nw: RefCell<HashMap<String, String>>,
}

/// The reader's idxWords for a pasted passage: Hebrew letters only, words of two letters or more.
fn idx_words(plain: &str) -> Vec<String> {
    let clean: String = plain
        .chars()
        .filter_map(|c| match c {
            '\u{05BE}' => Some(' '),
            '\u{0591}'..='\u{05C7}' => None,
            '"' | '\'' | '׳' | '״' | '`' => None,
            c => Some(c),
        })
        .collect();
    clean.split(|c: char| !('א'..='ת').contains(&c)).filter(|w| len(w) >= 2).map(str::to_string).collect()
}

pub struct Hit {
    pub snip: String,
    pub score: usize,
    pub words: Vec<String>,
}

impl Search {
    pub fn new(q: QueryIn) -> Result<Search, String> {
        if q.mode == "par" {
            let par_words: Vec<String> = idx_words(&q.par).iter().map(|w| norm_w(w)).collect();
            if par_words.len() < 4 {
                return Err("יש להדביק לפחות 4 מילים".into());
            }
            let par_big = par_words.windows(2).map(|p| format!("{} {}", loose_w(&p[0]), loose_w(&p[1]))).collect();
            return Ok(Search { q, terms: vec![], not: vec![], par_words, par_big, nw: Default::default() });
        }
        let terms: Vec<Term> = q.terms.iter().filter(|t| !t.text.trim().is_empty()).map(Term::new).collect();
        if terms.is_empty() {
            return Err("לא הוקלדו מילים".into());
        }
        let not = q.not.split_whitespace().map(|w| Term::new(&TermIn { text: w.into(), pre: true, plene: true, suf: true })).collect();
        Ok(Search { q, terms, not, par_words: vec![], par_big: HashSet::new(), nw: Default::default() })
    }
    pub fn is_par(&self) -> bool {
        self.q.mode == "par"
    }
    fn nw_of(&self, w: &str) -> String {
        if let Some(r) = self.nw.borrow().get(w) {
            return r.clone();
        }
        let r = norm_w(w);
        let mut m = self.nw.borrow_mut();
        if m.len() < 400_000 {
            m.insert(w.to_string(), r.clone());
        }
        r
    }
    /// The reader's test of one line of a book (the line as it is written, with its tags).
    pub fn test_line(&self, line: &str) -> Option<Hit> {
        let plain = if self.q.notes { strip_tags(line) } else { strip_tags(&without_notes(line)) };
        if plain.trim().is_empty() {
            return None;
        }
        let words: Vec<&str> = plain.split(|c: char| !word_char(c)).filter(|w| !w.is_empty()).collect();
        let nw: Vec<String> = words.iter().map(|w| self.nw_of(w)).collect();
        let (hit, score): (Vec<usize>, usize) = if self.is_par() {
            let mut sc = 0;
            let mut hits: Vec<usize> = vec![];
            let mut seen = HashSet::new();
            for k in 0..nw.len().saturating_sub(1) {
                if self.par_big.contains(&format!("{} {}", loose_w(&nw[k]), loose_w(&nw[k + 1]))) {
                    sc += 1;
                    for x in [k, k + 1] {
                        if seen.insert(x) {
                            hits.push(x);
                        }
                    }
                }
            }
            if sc < 2 {
                return None;
            }
            (hits, sc)
        } else {
            let pos: Vec<Vec<usize>> = self.terms.iter().map(|t| (0..nw.len()).filter(|&k| t.test(&nw[k])).collect()).collect();
            if pos.iter().any(|a| a.is_empty()) {
                return None;
            }
            if !self.not.is_empty() && nw.iter().any(|w| self.not.iter().any(|t| t.test(w))) {
                return None;
            }
            (proximity(&pos, self.q.dist, self.q.order)?, 0)
        };
        let lo = hit.iter().min().unwrap().saturating_sub(12);
        let hi = (hit.iter().max().unwrap() + 13).min(words.len());
        let hs: HashSet<usize> = hit.iter().copied().collect();
        let mut snip = String::new();
        if lo > 0 {
            snip.push_str("… ");
        }
        snip.push_str(&(lo..hi).map(|k| if hs.contains(&k) { format!("<mark>{}</mark>", esc(words[k])) } else { esc(words[k]) }).collect::<Vec<_>>().join(" "));
        if hi < words.len() {
            snip.push_str(" …");
        }
        Some(Hit { snip, score, words: hit.iter().map(|&k| words[k].to_string()).collect() })
    }
}

pub fn hit_json(k: &str, l: u64, r: &str, h: &Hit) -> Value {
    json!({ "k": k, "l": l, "r": r, "snip": h.snip, "score": h.score, "words": h.words })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn t(text: &str, pre: bool, plene: bool, suf: bool) -> Term {
        Term::new(&TermIn { text: text.into(), pre, plene, suf })
    }

    #[test]
    fn words_as_the_reader_matches_them() {
        let x = t("ארץ", true, true, true);
        assert!(x.test(&norm_w("וְהָאָרֶץ")));
        assert!(x.test(&norm_w("ארצות")));
        let y = t("ארץ", false, false, false);
        assert!(!y.test(&norm_w("והארץ")));
        assert!(y.test(&norm_w("ארץ")));
        // מלא/חסר
        let z = t("שלום", false, true, false);
        assert!(z.test(&norm_w("שלם")));
        // alternatives and wildcards
        let a = t("שמים | ארץ", true, true, true);
        assert!(a.test(&norm_w("השמים")) && a.test(&norm_w("לארץ")));
        let w = t("ב*ת", false, false, false);
        assert!(w.test("בית") && w.test("בריתת") && !w.test("בית ו"));
    }

    #[test]
    fn distance_and_order() {
        assert_eq!(proximity(&[vec![0], vec![3]], 5, false), Some(vec![0, 3]));
        assert_eq!(proximity(&[vec![0], vec![30]], 5, false), None);
        assert_eq!(proximity(&[vec![5], vec![1]], 5, true), None);
        assert_eq!(proximity(&[vec![5], vec![1]], 5, false), Some(vec![5, 1]));
    }

    #[test]
    fn a_line_with_a_snippet() {
        let s = Search::new(QueryIn { mode: "basic".into(), terms: vec![TermIn { text: "ארץ".into(), pre: true, plene: true, suf: true }], dist: 5, ..Default::default() }).unwrap();
        let h = s.test_line("בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ<i class=\"footnote\">ארץ</i>").unwrap();
        assert_eq!(h.snip, "בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת <mark>הָאָרֶץ</mark>");
        assert!(s.test_line("<i class=\"footnote\">ארץ</i>").is_none());
        let p = Search::new(QueryIn { mode: "par".into(), par: "בראשית ברא אלהים את השמים".into(), ..Default::default() }).unwrap();
        assert_eq!(p.test_line("ובו ציטוט: בראשית ברא אלהים את").unwrap().score, 3);
    }
}
