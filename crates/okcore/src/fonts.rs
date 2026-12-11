//! The fonts installed on the computer that can show Hebrew, for the reader's choice of a font
//! for the books and for the commentaries (the menus' font is fixed and comes with the program).

use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::OnceLock;

#[derive(Default, Clone, Copy)]
struct Has {
    /// a Hebrew letter (א)
    hebrew: bool,
    /// the vowel points (קמץ, פתח, חיריק…)
    niqqud: bool,
    /// the cantillation marks (אתנחתא, סוף פסוק…)
    teamim: bool,
}

fn has_of(data: &[u8], index: u32) -> Has {
    let Ok(f) = ttf_parser::Face::parse(data, index) else { return Has::default() };
    let all = |cs: &[char]| cs.iter().all(|&c| f.glyph_index(c).is_some());
    Has {
        hebrew: all(&['א', 'ש', 'ת']),
        niqqud: all(&['\u{05B0}', '\u{05B4}', '\u{05B7}', '\u{05B8}', '\u{05BC}']),
        teamim: all(&['\u{0591}', '\u{0596}', '\u{05A5}', '\u{05BD}']),
    }
}

/// The installed families that have Hebrew letters: `[{family, niqqud, teamim}]`, by name.
/// The list is read once (it takes a moment); `{fresh: true}` reads it again.
pub fn list(a: &Value) -> Value {
    static CACHE: OnceLock<Mutex<Option<Value>>> = OnceLock::new();
    let c = CACHE.get_or_init(|| Mutex::new(None));
    let fresh = a.get("fresh").and_then(|v| v.as_bool()).unwrap_or(false);
    if !fresh {
        if let Some(v) = c.lock().clone() {
            return v;
        }
    }
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let mut fams: BTreeMap<String, Has> = BTreeMap::new();
    for face in db.faces() {
        let Some((name, _)) = face.families.first() else { continue };
        if name.starts_with('.') || name.trim().is_empty() {
            continue;
        }
        let h = db.with_face_data(face.id, has_of).unwrap_or_default();
        if !h.hebrew {
            continue;
        }
        let e = fams.entry(name.clone()).or_default();
        e.hebrew = true;
        e.niqqud |= h.niqqud;
        e.teamim |= h.teamim;
    }
    let v = Value::Array(fams.into_iter().map(|(f, h)| json!({ "family": f, "niqqud": h.niqqud, "teamim": h.teamim })).collect());
    *c.lock() = Some(v.clone());
    v
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_the_hebrew_fonts_of_the_computer() {
        // not a font: no Hebrew
        assert!(!has_of(b"not a font", 0).hebrew);
        let l = list(&json!({ "fresh": true }));
        for f in l.as_array().unwrap() {
            assert!(!f["family"].as_str().unwrap().is_empty());
            // teamim without niqqud would be a strange font; a font with teamim is offered for the books
            assert!(f["niqqud"].is_boolean() && f["teamim"].is_boolean());
        }
        eprintln!("{} Hebrew fonts here: {}", l.as_array().unwrap().len(), l);
    }
}
