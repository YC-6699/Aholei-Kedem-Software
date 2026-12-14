//! Notes that a source keeps in a book of their own ("הערות על X", beside X), with nothing linking them to
//! the book: the marks in the book (`<sup>א</sup>`) and the notes (lines that begin with the same mark) are
//! matched in their order, and each note goes into the book as the reader's own footnote, right after its
//! mark (`<sup class="footnote-marker">א</sup><i class="footnote">…</i>`, the form Otzaria's own books use),
//! so a click on the mark shows it and the notes gather under each passage. The books are matched only when
//! nearly every mark finds its note; otherwise both stay as they were.

use regex::Regex;
use std::sync::OnceLock;

/// The share of marks and notes that must match before the notes are moved into the book.
pub const MIN_MATCH: f64 = 0.9;

/// The title of the book whose notes these are, when the title says so ("הערות על X").
pub fn notes_of(title: &str) -> Option<&str> {
    title.strip_prefix("הערות על ").map(str::trim).filter(|t| !t.is_empty())
}

fn mark_re() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r"<sup>([^<]{1,8})</sup>").unwrap())
}

fn start_re() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| {
        Regex::new(r"^((?:<[^>]+>)*)\s*(?:<sup>([^<]{1,8})</sup>|\(([א-ת]{1,3}|\d{1,4}[א-ת]?)\)|\[([א-ת]{1,3}|\d{1,4}[א-ת]?)\]|(\d{1,4}[א-ת]?)[ .)]|([א-ת]{1,3})[.)] )\s*").unwrap()
    })
}

/// The notes of a notes book, in their order: (mark, text). A line that does not begin with a mark continues
/// the note before it; headings and lines before the first note are left out.
pub fn entries(lines: &[String]) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = vec![];
    for l in lines {
        let s = l.trim();
        if s.is_empty() || crate::okpack::heading_level(s) > 0 {
            continue;
        }
        if let Some(c) = start_re().captures(s) {
            let mark = (2..=6).find_map(|i| c.get(i)).map(|m| m.as_str().trim().to_string()).unwrap_or_default();
            let lead = c.get(1).map(|m| m.as_str()).unwrap_or("");
            out.push((mark, format!("{lead}{}", &s[c.get(0).unwrap().end()..])));
        } else if let Some(last) = out.last_mut() {
            last.1.push_str("<br>");
            last.1.push_str(s);
        }
    }
    out
}

/// Pairs two sequences of marks in their order, skipping what one of them has and the other has not (a
/// few marks at a time): the pairs (index in a, index in b).
fn align(a: &[&str], b: &[&str]) -> Vec<(usize, usize)> {
    const LOOK: usize = 60;
    let (mut i, mut j) = (0, 0);
    let mut out = vec![];
    while i < a.len() && j < b.len() {
        if a[i] == b[j] {
            out.push((i, j));
            i += 1;
            j += 1;
            continue;
        }
        // the nearest place where the two meet again
        let mut found = None;
        'd: for d in 1..=2 * LOOK {
            for di in 0..=d.min(LOOK) {
                let dj = d - di;
                if dj > LOOK {
                    continue;
                }
                if i + di < a.len() && j + dj < b.len() && a[i + di] == b[j + dj] {
                    found = Some((di, dj));
                    break 'd;
                }
            }
        }
        match found {
            Some((di, dj)) => {
                i += di;
                j += dj;
            }
            None => {
                i += 1;
                j += 1;
            }
        }
    }
    out
}

/// What `merge` did: marks in the book, notes in the notes book, and how many were paired.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Merged {
    pub marks: usize,
    pub notes: usize,
    pub matched: usize,
}

/// Puts the notes into the book's lines, each after its mark, when at least `MIN_MATCH` of the marks and the
/// notes pair up. Returns what was found; the lines change only when the notes were moved in (`Ok`).
pub fn merge(book: &mut [String], notes: &[String]) -> Result<Merged, Merged> {
    let ents = entries(notes);
    let mut marks: Vec<(usize, usize, usize, String)> = vec![]; // line, start, end, mark
    for (n, l) in book.iter().enumerate() {
        for c in mark_re().captures_iter(l) {
            let m = c.get(0).unwrap();
            marks.push((n, m.start(), m.end(), c[1].trim().to_string()));
        }
    }
    let a: Vec<&str> = marks.iter().map(|m| m.3.as_str()).collect();
    let b: Vec<&str> = ents.iter().map(|e| e.0.as_str()).collect();
    let pairs = align(&a, &b);
    let r = Merged { marks: a.len(), notes: b.len(), matched: pairs.len() };
    if pairs.is_empty() || (pairs.len() as f64) < MIN_MATCH * a.len().max(b.len()) as f64 {
        return Err(r);
    }
    // from the end of each line back, so the places of the earlier marks stay right
    for &(i, j) in pairs.iter().rev() {
        let (n, s, e, ref mark) = marks[i];
        // the reader finds a note's end by the first </i>: the note's own italics become <em>
        let text = ents[j].1.replace("<i>", "<em>").replace("</i>", "</em>");
        let html = format!("<sup class=\"footnote-marker\">{mark}</sup><i class=\"footnote\">{text}</i>");
        book[n].replace_range(s..e, &html);
    }
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(s: &[&str]) -> Vec<String> {
        s.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn notes_go_after_their_marks() {
        let mut book = v(&["<h1>ספר</h1>", "טקסט<sup>א</sup> ועוד<sup>ב</sup>.", "שורה<sup>ג</sup>"]);
        let notes = v(&["<sup>א</sup> הערה ראשונה", "<sup>ב</sup> שניה <i>נטוי</i>", "המשך", "<sup>ג</sup> שלישית"]);
        let r = merge(&mut book, &notes).unwrap();
        assert_eq!(r, Merged { marks: 3, notes: 3, matched: 3 });
        assert_eq!(book[1], "טקסט<sup class=\"footnote-marker\">א</sup><i class=\"footnote\">הערה ראשונה</i> ועוד<sup class=\"footnote-marker\">ב</sup><i class=\"footnote\">שניה <em>נטוי</em><br>המשך</i>.");
        assert!(book[2].contains("<i class=\"footnote\">שלישית</i>"));
    }

    #[test]
    fn numbered_notes_and_a_missing_one() {
        let mut book: Vec<String> = (1..=40).map(|i| format!("שורה {i}<sup>{i}</sup>")).collect();
        let notes: Vec<String> = (1..=40).filter(|i| *i != 7).map(|i| format!("{i} הערה {i}")).collect();
        let r = merge(&mut book, &notes).unwrap();
        assert_eq!(r.matched, 39);
        assert_eq!(book[6], "שורה 7<sup>7</sup>");
        assert_eq!(book[7], "שורה 8<sup class=\"footnote-marker\">8</sup><i class=\"footnote\">הערה 8</i>");
    }

    #[test]
    fn unrelated_books_stay_apart() {
        let mut book = v(&["א<sup>1</sup>", "ב<sup>2</sup>", "ג<sup>3</sup>"]);
        let before = book.clone();
        assert!(merge(&mut book, &v(&["(א) משהו אחר"])).is_err());
        assert_eq!(book, before);
        assert_eq!(notes_of("הערות על חזון עובדיה - חנוכה"), Some("חזון עובדיה - חנוכה"));
        assert_eq!(notes_of("חזון עובדיה"), None);
    }
}
