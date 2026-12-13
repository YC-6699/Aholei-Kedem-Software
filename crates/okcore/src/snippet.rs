//! Result snippets with the matched words marked.

use crate::hebrew;
use crate::query::Highlight;

pub fn escape(s: &str) -> String {
    let mut o = String::with_capacity(s.len() + 8);
    for c in s.chars() {
        match c {
            '<' => o.push_str("&lt;"),
            '>' => o.push_str("&gt;"),
            '&' => o.push_str("&amp;"),
            '"' => o.push_str("&quot;"),
            '\u{0C}' => o.push(' '),
            '\n' | '\r' | '\t' => o.push(' '),
            c => o.push(c),
        }
    }
    o
}

pub fn token_matches(tok: &str, h: &Highlight, prefixes: bool) -> bool {
    let check = |v: &str| h.words.iter().any(|w| w == v) || h.wild.iter().any(|w| v.starts_with(w.as_str()));
    if check(tok) {
        return true;
    }
    if prefixes {
        return hebrew::prefix_variants(tok).iter().skip(1).any(|v| check(v));
    }
    false
}

/// Where the search window's preview marks the found words: for each text (a text node of the preview),
/// the found words as `[from, to, from, to, …]`, counted in UTF-16 units as the window counts them.
/// `{texts, highlight: {words, wild}, prefixes}`. (The window's own copy of the Hebrew rules, he.js, is gone.)
pub fn mark_ranges(a: &serde_json::Value) -> anyhow::Result<serde_json::Value> {
    let h: Highlight = serde_json::from_value(a.get("highlight").cloned().unwrap_or_default()).unwrap_or_default();
    let prefixes = a.get("prefixes").and_then(|v| v.as_bool()).unwrap_or(true);
    let texts = a.get("texts").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    let mut out = Vec::with_capacity(texts.len());
    for t in &texts {
        let text = t.as_str().unwrap_or("");
        let mut r: Vec<u64> = vec![];
        if !(h.words.is_empty() && h.wild.is_empty()) {
            // byte offsets → UTF-16 offsets, walking the text once
            let (mut b, mut u) = (0usize, 0u64);
            let mut chars = text.char_indices();
            let mut to16 = |at: usize| -> u64 {
                while b < at {
                    match chars.next() {
                        Some((_, c)) => {
                            b += c.len_utf8();
                            u += c.len_utf16() as u64;
                        }
                        None => break,
                    }
                }
                u
            };
            for tok in hebrew::tokenize(text) {
                if token_matches(&tok.text, &h, prefixes) {
                    let f = to16(tok.from);
                    let e = to16(tok.to);
                    r.push(f);
                    r.push(e);
                }
            }
        }
        out.push(serde_json::json!(r));
    }
    Ok(serde_json::Value::Array(out))
}

/// Best window of the text around the matches, as HTML.
pub fn snippet(text: &str, h: &Highlight, prefixes: bool, window: usize) -> (String, usize) {
    if text.is_empty() {
        return (String::new(), 0);
    }
    // pass 1: indexes of matching tokens (and which term they are, to prefer windows with several terms)
    let mut hits: Vec<(usize, String)> = Vec::new();
    let mut count = 0usize;
    let mut idx = 0usize;
    hebrew::tokenize_into(text, &mut |t| {
        if token_matches(&t.text, h, prefixes) {
            count += 1;
            if hits.len() < 2000 {
                hits.push((idx, t.text.clone()));
            }
        }
        idx += 1;
    });
    let (start_tok, end_tok) = if hits.is_empty() {
        (0usize, window)
    } else {
        // window with the most distinct matched words, then the most matches
        let mut best = (0usize, 0usize, hits[0].0);
        let mut j = 0usize;
        for i in 0..hits.len() {
            while hits[i].0 - hits[j].0 >= window {
                j += 1;
            }
            let distinct = {
                let mut d: Vec<&str> = hits[j..=i].iter().map(|x| x.1.as_str()).collect();
                d.sort();
                d.dedup();
                d.len()
            };
            let n = i - j + 1;
            if (distinct, n) > (best.0, best.1) {
                best = (distinct, n, hits[j].0);
            }
        }
        let first = best.2;
        let s = first.saturating_sub(window / 3);
        (s, s + window)
    };
    // pass 2: cut the text and mark
    let mut out = String::new();
    let mut idx = 0usize;
    let mut from_byte: Option<usize> = None;
    let mut last_byte = 0usize;
    let mut marks: Vec<(usize, usize)> = Vec::new();
    hebrew::tokenize_into(text, &mut |t| {
        if idx >= start_tok && idx < end_tok {
            if from_byte.is_none() {
                from_byte = Some(t.from);
            }
            last_byte = t.to;
            if token_matches(&t.text, h, prefixes) {
                marks.push((t.from, t.to));
            }
        }
        idx += 1;
    });
    let Some(from) = from_byte else { return (String::new(), count) };
    if start_tok > 0 {
        out.push_str("… ");
    }
    let mut p = from;
    for (a, b) in marks {
        out.push_str(&escape(&text[p..a]));
        out.push_str("<mark>");
        out.push_str(&escape(&text[a..b]));
        out.push_str("</mark>");
        p = b;
    }
    out.push_str(&escape(&text[p..last_byte]));
    if end_tok < idx {
        out.push_str(" …");
    }
    (out.split_whitespace().collect::<Vec<_>>().join(" "), count)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn marks_with_prefix_and_niqqud() {
        let h = Highlight { words: vec!["שבת".into()], ..Default::default() };
        let (s, n) = snippet("ויהי בַּשַּׁבָּת הזאת, ושבת שלום", &h, true, 20);
        assert_eq!(n, 2);
        assert!(s.contains("<mark>בַּשַּׁבָּת</mark>"), "{s}");
        assert!(s.contains("<mark>ושבת</mark>"), "{s}");
        let (_, n) = snippet("ויהי בַּשַּׁבָּת הזאת", &h, false, 20);
        assert_eq!(n, 0);
    }

    #[test]
    fn mark_ranges_in_utf16_like_the_window() {
        let a = serde_json::json!({ "texts": ["𝔸 בַּשַּׁבָּת ושבת", "", "אין כאן"], "highlight": { "words": ["שבת"], "wild": [] }, "prefixes": true });
        let r = mark_ranges(&a).unwrap();
        // 𝔸 is two UTF-16 units; בַּשַּׁבָּת is 11 (letters and marks)
        assert_eq!(r, serde_json::json!([[3, 14, 15, 19], [], []]));
        assert_eq!(crate::query::raw_terms("שמים -חושך \"בראשית ברא\" OR ארץ* NEAR/3 x או לא"), vec!["שמים", "בראשית", "ברא", "ארץ", "לא"]);
    }
}
