//! Search syntax:
//!   מילה מילה         – all words (AND)
//!   "ביטוי מדויק"      – exact phrase;  "א ב"~5  – the words within 5 words of each other
//!   א NEAR/5 ב  or  א ~5 ב – the two words within 5 words, in any order
//!   א OR ב  /  א | ב   – either
//!   NOT א  /  -א       – without
//!   ( … )              – grouping;   מיל*  – any ending
//! AND / OR / NOT may also be written וגם / או / ללא when they stand between other words.

use crate::hebrew;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq)]
pub enum Node {
    Word { w: String, wild: bool },
    Phrase { words: Vec<String>, slop: u32 },
    Near { a: Vec<String>, b: Vec<String>, n: u32 },
    And(Vec<Node>),
    Or(Vec<Node>),
    Not(Box<Node>),
}

#[derive(Debug, Clone, PartialEq)]
enum Lx {
    LP,
    RP,
    And,
    Or,
    Not,
    Near(u32),
    Phrase(String, Option<u32>),
    Word(String),
}

fn lex(q: &str) -> Vec<Lx> {
    let mut out = Vec::new();
    let cs: Vec<char> = q.chars().collect();
    let mut i = 0;
    while i < cs.len() {
        let c = cs[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        match c {
            '(' => {
                out.push(Lx::LP);
                i += 1;
            }
            ')' => {
                out.push(Lx::RP);
                i += 1;
            }
            '"' | '״' | '“' | '”' | '„' => {
                // a gershayim inside a word (רמב״ם) is not a quote: only treat it as a quote at a word start
                let mut j = i + 1;
                let mut s = String::new();
                while j < cs.len() && !matches!(cs[j], '"' | '״' | '“' | '”' | '„') {
                    s.push(cs[j]);
                    j += 1;
                }
                i = (j + 1).min(cs.len());
                let mut slop = None;
                if i < cs.len() && cs[i] == '~' {
                    let mut k = i + 1;
                    let mut n = String::new();
                    while k < cs.len() && cs[k].is_ascii_digit() {
                        n.push(cs[k]);
                        k += 1;
                    }
                    if let Ok(v) = n.parse() {
                        slop = Some(v);
                        i = k;
                    }
                }
                out.push(Lx::Phrase(s, slop));
            }
            '|' => {
                out.push(Lx::Or);
                i += 1;
                while i < cs.len() && cs[i] == '|' {
                    i += 1;
                }
            }
            '&' => {
                out.push(Lx::And);
                i += 1;
                while i < cs.len() && cs[i] == '&' {
                    i += 1;
                }
            }
            '!' => {
                out.push(Lx::Not);
                i += 1;
            }
            '-' if out.last().map(|l| !matches!(l, Lx::Word(_) | Lx::Phrase(..) | Lx::RP)).unwrap_or(true) || i == 0 || cs[i - 1].is_whitespace() => {
                out.push(Lx::Not);
                i += 1;
            }
            '~' => {
                let mut k = i + 1;
                let mut n = String::new();
                while k < cs.len() && cs[k].is_ascii_digit() {
                    n.push(cs[k]);
                    k += 1;
                }
                out.push(Lx::Near(n.parse().unwrap_or(5)));
                i = k;
            }
            _ => {
                let mut j = i;
                let mut s = String::new();
                while j < cs.len() && !cs[j].is_whitespace() && !matches!(cs[j], '(' | ')' | '|' | '&' | '~') {
                    // a quote that closes a word (abbreviation) belongs to the word, one that opens a phrase does not
                    s.push(cs[j]);
                    j += 1;
                }
                i = j;
                let up = s.to_uppercase();
                if let Some(rest) = up.strip_prefix("NEAR/").or_else(|| up.strip_prefix("W/")) {
                    out.push(Lx::Near(rest.parse().unwrap_or(5)));
                } else if up == "NEAR" {
                    out.push(Lx::Near(5));
                } else {
                    match up.as_str() {
                        "AND" => out.push(Lx::And),
                        "OR" => out.push(Lx::Or),
                        "NOT" => out.push(Lx::Not),
                        _ => out.push(Lx::Word(s)),
                    }
                }
            }
        }
    }
    // Hebrew operator words only when they stand between two terms
    let n = out.len();
    let is_term = |l: Option<&Lx>| matches!(l, Some(Lx::Word(_)) | Some(Lx::Phrase(..)) | Some(Lx::RP) | Some(Lx::LP));
    let mut res = Vec::with_capacity(n);
    for k in 0..n {
        if let Lx::Word(w) = &out[k] {
            let between = k > 0 && k + 1 < n && is_term(out.get(k - 1)) && is_term(out.get(k + 1));
            if between {
                match w.as_str() {
                    "וגם" => {
                        res.push(Lx::And);
                        continue;
                    }
                    "או" => {
                        res.push(Lx::Or);
                        continue;
                    }
                    "ללא" | "בלי" => {
                        res.push(Lx::Not);
                        continue;
                    }
                    _ => {}
                }
            }
        }
        res.push(out[k].clone());
    }
    res
}

struct P {
    t: Vec<Lx>,
    i: usize,
}

fn words_of(s: &str) -> Vec<String> {
    hebrew::tokenize(s).into_iter().map(|t| t.text).collect()
}

fn word_node(raw: &str) -> Option<Node> {
    let wild = raw.ends_with('*');
    let ws = words_of(raw.trim_end_matches('*'));
    match ws.len() {
        0 => None,
        1 => Some(Node::Word { w: ws[0].clone(), wild }),
        _ => Some(Node::Phrase { words: ws, slop: 0 }), // e.g. על־פני
    }
}

impl P {
    fn peek(&self) -> Option<&Lx> {
        self.t.get(self.i)
    }
    fn or(&mut self) -> Option<Node> {
        let mut v = vec![];
        if let Some(n) = self.and() {
            v.push(n);
        }
        while self.peek() == Some(&Lx::Or) {
            self.i += 1;
            if let Some(n) = self.and() {
                v.push(n);
            }
        }
        match v.len() {
            0 => None,
            1 => v.pop(),
            _ => Some(Node::Or(v)),
        }
    }
    fn and(&mut self) -> Option<Node> {
        let mut v = vec![];
        loop {
            match self.peek() {
                None | Some(Lx::RP) | Some(Lx::Or) => break,
                Some(Lx::And) => {
                    self.i += 1;
                    continue;
                }
                _ => {}
            }
            let before = self.i;
            if let Some(n) = self.unary() {
                v.push(n);
            }
            if self.i == before {
                self.i += 1; // stray token
            }
        }
        match v.len() {
            0 => None,
            1 => v.pop(),
            _ => Some(Node::And(v)),
        }
    }
    fn unary(&mut self) -> Option<Node> {
        if self.peek() == Some(&Lx::Not) {
            self.i += 1;
            return self.unary().map(|n| Node::Not(Box::new(n)));
        }
        let first = self.primary()?;
        // proximity: term NEAR/n term
        if let Some(Lx::Near(n)) = self.peek().cloned() {
            self.i += 1;
            if let Some(second) = self.primary() {
                let flat = |x: &Node| -> Option<Vec<String>> {
                    match x {
                        Node::Word { w, .. } => Some(vec![w.clone()]),
                        Node::Phrase { words, .. } => Some(words.clone()),
                        _ => None,
                    }
                };
                if let (Some(a), Some(b)) = (flat(&first), flat(&second)) {
                    return Some(Node::Near { a, b, n });
                }
                return Some(Node::And(vec![first, second]));
            }
        }
        Some(first)
    }
    fn primary(&mut self) -> Option<Node> {
        match self.peek().cloned()? {
            Lx::LP => {
                self.i += 1;
                let n = self.or();
                if self.peek() == Some(&Lx::RP) {
                    self.i += 1;
                }
                n
            }
            Lx::Phrase(s, slop) => {
                self.i += 1;
                let ws = words_of(&s);
                match ws.len() {
                    0 => None,
                    1 => Some(Node::Word { w: ws[0].clone(), wild: false }),
                    _ => Some(Node::Phrase { words: ws, slop: slop.unwrap_or(0) }),
                }
            }
            Lx::Word(w) => {
                self.i += 1;
                word_node(&w)
            }
            _ => None,
        }
    }
}

pub fn parse(q: &str) -> Option<Node> {
    let mut p = P { t: lex(q), i: 0 };
    let mut v = vec![];
    while p.i < p.t.len() {
        let before = p.i;
        if let Some(n) = p.or() {
            v.push(n);
        }
        if p.i == before {
            p.i += 1;
        }
    }
    match v.len() {
        0 => None,
        1 => v.pop(),
        _ => Some(Node::And(v)),
    }
}

/// Turn a plain list of words into "all of them within `n` words of each other".
pub fn apply_near(node: Node, n: u32) -> Node {
    match node {
        Node::And(v) if v.len() >= 2 && v.iter().all(|x| matches!(x, Node::Word { wild: false, .. })) => {
            let ws: Vec<String> = v.into_iter().map(|x| if let Node::Word { w, .. } = x { w } else { unreachable!() }).collect();
            if ws.len() == 2 {
                Node::Near { a: vec![ws[0].clone()], b: vec![ws[1].clone()], n }
            } else {
                Node::Phrase { words: ws.clone(), slop: n * (ws.len() as u32 - 1) }
            }
        }
        other => other,
    }
}

/// What to highlight in results and previews. `raw`: the query's plain words as typed (operators, excluded
/// words, brackets and quotes taken out), for the PDF viewer, which looks for them in a page's own text.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Highlight {
    pub words: Vec<String>,
    pub wild: Vec<String>,
    #[serde(default)]
    pub raw: Vec<String>,
}

/// The query's plain words as typed (the search window's rawTerms, he.js, before it moved here).
pub fn raw_terms(q: &str) -> Vec<String> {
    use regex::Regex;
    use std::sync::OnceLock;
    static R: OnceLock<[Regex; 5]> = OnceLock::new();
    let sp = r"[[\s\x{FEFF}]--\x{85}]";
    let r = R.get_or_init(|| {
        [
            Regex::new(r"(?i-u:\b)(?i:AND|OR|NOT|NEAR/?[0-9]*|W/[0-9]+)(?-u:\b)").unwrap(),
            Regex::new(&format!(r"(^|{sp})(?:וגם|או|ללא|בלי)({sp})")).unwrap(),
            Regex::new(&format!(r"(^|{sp})-[^\s\x{{FEFF}}]+")).unwrap(),
            Regex::new(r"[()|&!~*]").unwrap(),
            Regex::new(&format!(r#"(^|{sp})["״“”]|["״“”]({sp}|$)"#)).unwrap(),
        ]
    });
    let mut s = r[0].replace_all(q, " ").into_owned();
    // JavaScript's (?=\s) does not take the space: here it is put back, and the next word is tried again
    loop {
        let t = r[1].replace_all(&s, " $2").into_owned();
        if t == s {
            break;
        }
        s = t;
    }
    let s = r[2].replace_all(&s, " ");
    let s = r[3].replace_all(&s, " ");
    let s = r[4].replace_all(&s, " ");
    s.split(|c: char| crate::hebnum::js_space(c)).map(|w| w.trim_end_matches(|c: char| c.is_ascii_digit()).trim_matches(|c: char| crate::hebnum::js_space(c))).filter(|w| w.chars().count() > 1).map(String::from).collect()
}

pub fn highlight_terms(n: &Node) -> Highlight {
    let mut h = Highlight::default();
    fn walk(n: &Node, h: &mut Highlight, neg: bool) {
        match n {
            Node::Word { w, wild } => {
                if !neg {
                    if *wild {
                        h.wild.push(w.clone())
                    } else {
                        h.words.push(w.clone())
                    }
                }
            }
            Node::Phrase { words, .. } => {
                if !neg {
                    h.words.extend(words.iter().cloned())
                }
            }
            Node::Near { a, b, .. } => {
                if !neg {
                    h.words.extend(a.iter().cloned());
                    h.words.extend(b.iter().cloned());
                }
            }
            Node::And(v) | Node::Or(v) => v.iter().for_each(|x| walk(x, h, neg)),
            Node::Not(x) => walk(x, h, !neg),
        }
    }
    walk(n, &mut h, false);
    h.words.sort();
    h.words.dedup();
    h.wild.sort();
    h.wild.dedup();
    h
}

#[cfg(test)]
mod tests {
    use super::*;
    fn w(s: &str) -> Node {
        Node::Word { w: s.into(), wild: false }
    }
    #[test]
    fn basic() {
        assert_eq!(parse("שבת קודש"), Some(Node::And(vec![w("שבת"), w("קודש")])));
        assert_eq!(parse("שבת OR חג"), Some(Node::Or(vec![w("שבת"), w("חג")])));
        assert_eq!(parse("שבת -חג"), Some(Node::And(vec![w("שבת"), Node::Not(Box::new(w("חג")))])));
        assert_eq!(parse("שבת או חג"), Some(Node::Or(vec![w("שבת"), w("חג")])));
        assert_eq!(parse("\"רב סעדיה\"~3"), Some(Node::Phrase { words: vec!["רב".into(), "סעדיה".into()], slop: 3 }));
        assert_eq!(parse("רב NEAR/4 גאון"), Some(Node::Near { a: vec!["רב".into()], b: vec!["גאונ".into()], n: 4 }));
        assert_eq!(parse("(א | ב) ג"), Some(Node::And(vec![Node::Or(vec![w("א"), w("ב")]), w("ג")])));
    }
    #[test]
    fn abbreviation_is_a_word() {
        assert_eq!(parse("רמב\"ם"), Some(w("רמבמ")));
        assert_eq!(parse("רמב״ם הלכות"), Some(Node::And(vec![w("רמבמ"), w("הלכות")])));
    }
    #[test]
    fn hyphen_inside_word() {
        // a maqaf-like hyphen inside a word splits it into a phrase, a leading minus negates
        assert_eq!(parse("בית-המקדש"), Some(Node::Phrase { words: vec!["בית".into(), "המקדש".into()], slop: 0 }));
    }
}
