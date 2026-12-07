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
        let h = Highlight { words: vec!["שבת".into()], wild: vec![] };
        let (s, n) = snippet("ויהי בַּשַּׁבָּת הזאת, ושבת שלום", &h, true, 20);
        assert_eq!(n, 2);
        assert!(s.contains("<mark>בַּשַּׁבָּת</mark>"), "{s}");
        assert!(s.contains("<mark>ושבת</mark>"), "{s}");
        let (_, n) = snippet("ויהי בַּשַּׁבָּת הזאת", &h, false, 20);
        assert_eq!(n, 0);
    }
}
