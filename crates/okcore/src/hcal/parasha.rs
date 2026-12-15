//! The weekly portion. Its order in a year depends only on the kind of the year (the weekday of Rosh Hashana and
//! the year's length: 14 kinds) and on the place (Israel or the diaspora); `partable.rs` holds the reading of every
//! Shabbat of each kind, checked against the full calendar of five hundred years.
use super::partable::{NAMES, TABLE};
use super::*;

/// The portion read on the Shabbat rd ("וישב", "תזריע-מצורע"), or None on a festival
pub fn of(rd: i64, israel: bool) -> Option<String> {
    if dow(rd) != 6 {
        return None;
    }
    let (y, _, _) = hebrew_from_fixed(rd);
    let rh = new_year(y);
    let key = (israel as u8, dow(rh), days_in_year(y));
    let row = TABLE.iter().find(|r| (r.0, r.1, r.2) == key)?;
    let first = shabbat_on_or_after(rh);
    let i = ((rd - first) / 7) as usize;
    let tok = row.3.split(' ').nth(i)?;
    if tok == "_" {
        return None;
    }
    Some(tok.split('-').filter_map(|n| n.parse::<usize>().ok()).map(|n| NAMES[n]).collect::<Vec<_>>().join("-"))
}

/// The portion of the coming Shabbat (or of this one), for a day of the week: "פרשת וישב"
pub fn of_week(rd: i64, israel: bool) -> Option<String> {
    let s = shabbat_on_or_after(rd);
    for k in 0..8 {
        if let Some(p) = of(s + 7 * k, israel) {
            return Some(p);
        }
    }
    None
}
