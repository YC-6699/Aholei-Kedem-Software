//! Hebrew-aware normalisation and tokenisation.
//!
//! * niqqud and cantillation marks are ignored
//! * geresh / gershayim / ASCII quotes inside a word are dropped, so רמב"ם == רמב״ם == רמבם
//! * final letters are folded (ך→כ …), so the same stem matches in every position
//! * Latin letters are lower-cased
//! * the prefix letters ו ה ב כ ל מ ש can be peeled off (as real combinations, e.g. וב, שה, וכש)

use unicode_normalization::UnicodeNormalization;

/// One token with its byte span in the original text.
#[derive(Debug, Clone, PartialEq)]
pub struct Tok {
    pub text: String,
    pub from: usize,
    pub to: usize,
}

#[inline]
pub fn is_mark(c: char) -> bool {
    // U+0591..U+05C7 except the punctuation in that block (maqaf, paseq, sof pasuq, nun hafukha)
    let u = c as u32;
    (0x0591..=0x05C7).contains(&u) && !matches!(u, 0x05BE | 0x05C0 | 0x05C3 | 0x05C6)
        || (0x0300..=0x036F).contains(&u) // combining marks from NFD of Latin text
}

#[inline]
fn is_quote(c: char) -> bool {
    matches!(c, '"' | '\'' | '׳' | '״' | '`' | '’' | '‘' | '”' | '“' | '´')
}

#[inline]
pub fn is_word_char(c: char) -> bool {
    let u = c as u32;
    // Hebrew points count as "alphabetic" in Unicode, so marks are excluded first
    !is_mark(c) && ((0x05D0..=0x05EA).contains(&u) || (0x05F0..=0x05F2).contains(&u) || c.is_alphanumeric())
}

#[inline]
fn fold_final(c: char) -> char {
    match c {
        'ך' => 'כ',
        'ם' => 'מ',
        'ן' => 'נ',
        'ף' => 'פ',
        'ץ' => 'צ',
        _ => c,
    }
}

/// Normalise a single word (no spaces expected).
pub fn norm_word(w: &str) -> String {
    let mut out = String::with_capacity(w.len());
    for c in w.nfd() {
        if is_mark(c) || is_quote(c) {
            continue;
        }
        let c = fold_final(c);
        if c.is_uppercase() {
            out.extend(c.to_lowercase());
        } else {
            out.push(c);
        }
    }
    out
}

/// Split text into normalised tokens, keeping byte offsets into the original text.
pub fn tokenize(text: &str) -> Vec<Tok> {
    let mut out = Vec::new();
    tokenize_into(text, &mut |t| out.push(t));
    out
}

pub fn tokenize_into(text: &str, sink: &mut dyn FnMut(Tok)) {
    let mut cur = String::new();
    let mut start = 0usize;
    let mut last_end = 0usize; // end of the last word character (byte offset)
    let mut chars = text.char_indices().peekable();
    while let Some((i, c)) = chars.next() {
        if is_word_char(c) {
            if cur.is_empty() {
                start = i;
            }
            push_norm(&mut cur, c);
            last_end = i + c.len_utf8();
        } else if is_mark(c) && !cur.is_empty() {
            // niqqud inside a word: skip, the word goes on
            last_end = i + c.len_utf8();
        } else if is_quote(c) && !cur.is_empty() && chars.peek().map(|&(_, n)| is_word_char(n)).unwrap_or(false) {
            // geresh / gershayim between letters: part of the word (רמב"ם, ר' as abbreviation ends the word)
        } else if !cur.is_empty() {
            sink(Tok { text: std::mem::take(&mut cur), from: start, to: last_end });
        }
    }
    if !cur.is_empty() {
        sink(Tok { text: cur, from: start, to: last_end });
    }
}

#[inline]
fn push_norm(out: &mut String, c: char) {
    // presentation forms (U+FB1D..U+FB4F) and other composed letters: decompose, drop marks
    if (0xFB1D..=0xFB4F).contains(&(c as u32)) {
        for d in std::iter::once(c).nfkd() {
            if !is_mark(d) {
                out.push(fold_final(d));
            }
        }
        return;
    }
    let c = fold_final(c);
    if c.is_uppercase() {
        out.extend(c.to_lowercase());
    } else {
        out.push(c);
    }
}

/// Prefix combinations that really occur in Hebrew writing.
pub const PREFIXES: &[&str] = &[
    "ו", "ה", "ב", "כ", "ל", "מ", "ש", "וה", "וב", "וכ", "ול", "ומ", "וש", "שה", "שב", "שכ", "של", "שמ", "מה", "כש", "לכש",
    "וכש", "ושה", "ושב", "ושכ", "ושל", "ושמ", "ומה", "ולכש", "בה", "כה", "לה",
];

/// The word itself plus every form left after removing a known prefix (at least two letters must remain).
pub fn prefix_variants(w: &str) -> Vec<String> {
    let mut v = vec![w.to_string()];
    let n = w.chars().count();
    if n < 3 || !w.chars().next().map(|c| ('\u{05D0}'..='\u{05EA}').contains(&c)).unwrap_or(false) {
        return v;
    }
    for p in PREFIXES {
        if let Some(rest) = w.strip_prefix(p) {
            if rest.chars().count() >= 2 && !v.iter().any(|x| x == rest) {
                v.push(rest.to_string());
            }
        }
    }
    v
}

/// Normalise free text the same way as the index does (for display-independent comparisons).
pub fn norm_text(text: &str) -> String {
    tokenize(text).into_iter().map(|t| t.text).collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn niqqud_and_quotes() {
        let t: Vec<String> = tokenize("בְּרֵאשִׁ֖ית בָּרָ֣א, רמב\"ם ורמב״ם רמב׳ם; ר' יוסף").into_iter().map(|t| t.text).collect();
        assert_eq!(t, vec!["בראשית", "ברא", "רמבמ", "ורמבמ", "רמבמ", "ר", "יוספ"]);
    }
    #[test]
    fn offsets_point_into_original() {
        let s = "שָׁלוֹם עולם";
        let t = tokenize(s);
        assert_eq!(&s[t[0].from..t[0].to], "שָׁלוֹם");
        assert_eq!(&s[t[1].from..t[1].to], "עולם");
    }
    #[test]
    fn maqaf_splits() {
        let t: Vec<String> = tokenize("עַל־פְּנֵי").into_iter().map(|t| t.text).collect();
        assert_eq!(t, vec!["על", "פני"]);
    }
    #[test]
    fn prefixes() {
        let v = prefix_variants("ובשבת");
        assert!(v.contains(&"שבת".to_string()));
        assert!(v.contains(&"בשבת".to_string()));
        assert!(!v.contains(&"בת".to_string()));
        assert_eq!(prefix_variants("בת"), vec!["בת"]);
        assert!(prefix_variants("וכשהלכ").contains(&"הלכ".to_string()));
    }
    #[test]
    fn latin_lower() {
        assert_eq!(norm_word("Saadia"), "saadia");
    }
}
