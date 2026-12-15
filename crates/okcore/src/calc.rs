//! The tool "חשבון ושיעורים" (reader/src/73-calc.js): every calculation is here, the window only draws.
//! - dates: a day in the Hebrew calendar, the Gregorian (and Julian, before the reform), and the Hijri
//!   (the fixed, tabular count), from any of them to all the others; the years of the other counts
//!   (לשטרות, לחורבן …); the time between two days; a day with years, months or days added.
//!   The Hebrew calendar is the fixed calendar (molad, dehiyyot), by the arithmetic of Dershowitz and
//!   Reingold, on "fixed" day numbers (day 1 = Monday, 1 January of the year 1, Gregorian).
//! - gematria: a word or a verse by several ways of counting, a sum written in letters, and the words,
//!   phrases and verses of books whose value is a given number (`gem_find`, in slices like `text_grep`).
//!
//! Commands (`api.rs`): `cal_info`, `cal_months`, `cal_diff`, `cal_add`, `cal_year`, `gem`, `gem_calc`, `gem_find`.

use crate::booktext;
use crate::hebnum::{heb, strip_all_marks};
use anyhow::{anyhow, Result};
use regex::Regex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

/* ------------------------------------------------------------------ arithmetic of days */

fn fdiv(a: i64, b: i64) -> i64 {
    a.div_euclid(b)
}
fn fmod(a: i64, b: i64) -> i64 {
    a.rem_euclid(b)
}

fn greg_leap(y: i64) -> bool {
    fmod(y, 4) == 0 && !matches!(fmod(y, 400), 100 | 200 | 300)
}
pub fn fixed_from_greg(y: i64, m: i64, d: i64) -> i64 {
    365 * (y - 1) + fdiv(y - 1, 4) - fdiv(y - 1, 100) + fdiv(y - 1, 400) + fdiv(367 * m - 362, 12)
        + if m <= 2 { 0 } else if greg_leap(y) { -1 } else { -2 }
        + d
}
fn greg_year(date: i64) -> i64 {
    let d0 = date - 1;
    let n400 = fdiv(d0, 146097);
    let d1 = fmod(d0, 146097);
    let n100 = fdiv(d1, 36524);
    let d2 = fmod(d1, 36524);
    let n4 = fdiv(d2, 1461);
    let d3 = fmod(d2, 1461);
    let n1 = fdiv(d3, 365);
    let y = 400 * n400 + 100 * n100 + 4 * n4 + n1;
    if n100 == 4 || n1 == 4 { y } else { y + 1 }
}
pub fn greg_from_fixed(date: i64) -> (i64, i64, i64) {
    let y = greg_year(date);
    let prior = date - fixed_from_greg(y, 1, 1);
    let corr = if date < fixed_from_greg(y, 3, 1) { 0 } else if greg_leap(y) { 1 } else { 2 };
    let m = fdiv(12 * (prior + corr) + 373, 367);
    (y, m, date - fixed_from_greg(y, m, 1) + 1)
}
fn greg_days(y: i64, m: i64) -> i64 {
    match m {
        2 => if greg_leap(y) { 29 } else { 28 },
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

// Julian: years before 1 are counted as astronomers do here too (0 = 1 BCE)
fn jul_leap(y: i64) -> bool {
    fmod(y, 4) == 0
}
const JUL_EPOCH: i64 = -1; // fixed_from_greg(0, 12, 30)
pub fn fixed_from_jul(y: i64, m: i64, d: i64) -> i64 {
    JUL_EPOCH - 1 + 365 * (y - 1) + fdiv(y - 1, 4) + fdiv(367 * m - 362, 12)
        + if m <= 2 { 0 } else if jul_leap(y) { -1 } else { -2 }
        + d
}
pub fn jul_from_fixed(date: i64) -> (i64, i64, i64) {
    let y = fdiv(4 * (date - JUL_EPOCH) + 1464, 1461);
    let prior = date - fixed_from_jul(y, 1, 1);
    let corr = if date < fixed_from_jul(y, 3, 1) { 0 } else if jul_leap(y) { 1 } else { 2 };
    let m = fdiv(12 * (prior + corr) + 373, 367);
    (y, m, date - fixed_from_jul(y, m, 1) + 1)
}
fn jul_days(y: i64, m: i64) -> i64 {
    if m == 2 { if jul_leap(y) { 29 } else { 28 } } else { greg_days(1, m) }
}
/// the first day of the Gregorian calendar: 15 October 1582
fn reform() -> i64 {
    fixed_from_greg(1582, 10, 15)
}

/* Hebrew: months numbered from Nisan (1) to Adar (12) and Adar II (13); the year begins in Tishrei (7) */
const HEB_EPOCH: i64 = -1373427; // fixed_from_jul(-3760, 10, 7)
pub fn heb_leap(y: i64) -> bool {
    fmod(7 * y + 1, 19) < 7
}
fn heb_last_month(y: i64) -> i64 {
    if heb_leap(y) { 13 } else { 12 }
}
fn heb_elapsed(y: i64) -> i64 {
    let months = fdiv(235 * y - 234, 19);
    let parts = 12084 + 13753 * months;
    let day = 29 * months + fdiv(parts, 25920);
    if fmod(3 * (day + 1), 7) < 3 { day + 1 } else { day }
}
fn heb_delay(y: i64) -> i64 {
    let (a, b, c) = (heb_elapsed(y - 1), heb_elapsed(y), heb_elapsed(y + 1));
    if c - b == 356 { 2 } else if b - a == 382 { 1 } else { 0 }
}
fn heb_new_year(y: i64) -> i64 {
    HEB_EPOCH + heb_elapsed(y) + heb_delay(y)
}
pub fn heb_year_days(y: i64) -> i64 {
    heb_new_year(y + 1) - heb_new_year(y)
}
pub fn heb_month_days(y: i64, m: i64) -> i64 {
    let n = heb_year_days(y);
    let short = matches!(m, 2 | 4 | 6 | 10 | 13)
        || (m == 12 && !heb_leap(y))
        || (m == 8 && n % 10 != 5)
        || (m == 9 && n % 10 == 3);
    if short { 29 } else { 30 }
}
pub fn fixed_from_heb(y: i64, m: i64, d: i64) -> i64 {
    let mut days = heb_new_year(y) + d - 1;
    if m < 7 {
        for k in 7..=heb_last_month(y) {
            days += heb_month_days(y, k);
        }
        for k in 1..m {
            days += heb_month_days(y, k);
        }
    } else {
        for k in 7..m {
            days += heb_month_days(y, k);
        }
    }
    days
}
pub fn heb_from_fixed(date: i64) -> (i64, i64, i64) {
    let approx = fdiv((date - HEB_EPOCH) * 98496, 35975351) + 1;
    let mut y = approx - 1;
    while heb_new_year(y + 1) <= date {
        y += 1;
    }
    let start = if date < fixed_from_heb(y, 1, 1) { 7 } else { 1 };
    let mut m = start;
    while date > fixed_from_heb(y, m, heb_month_days(y, m)) {
        m += 1;
    }
    (y, m, date - fixed_from_heb(y, m, 1) + 1)
}
/// the months of a year in their order, from Tishrei
pub fn heb_months_in_order(y: i64) -> Vec<i64> {
    let mut v: Vec<i64> = (7..=heb_last_month(y)).collect();
    v.extend(1..7);
    v
}
pub fn heb_month_name(y: i64, m: i64) -> &'static str {
    match m {
        1 => "ניסן",
        2 => "אייר",
        3 => "סיון",
        4 => "תמוז",
        5 => "אב",
        6 => "אלול",
        7 => "תשרי",
        8 => "חשון",
        9 => "כסלו",
        10 => "טבת",
        11 => "שבט",
        12 => if heb_leap(y) { "אדר א׳" } else { "אדר" },
        _ => "אדר ב׳",
    }
}

/* Hijri, the fixed (tabular) count: it may differ by a day or two from the months as they are seen */
const ISL_EPOCH: i64 = 227015; // fixed_from_jul(622, 7, 16)
pub fn fixed_from_hijri(y: i64, m: i64, d: i64) -> i64 {
    ISL_EPOCH - 1 + (y - 1) * 354 + fdiv(3 + 11 * y, 30) + 29 * (m - 1) + fdiv(m, 2) + d
}
pub fn hijri_from_fixed(date: i64) -> (i64, i64, i64) {
    let y = fdiv(30 * (date - ISL_EPOCH) + 10646, 10631);
    let prior = date - fixed_from_hijri(y, 1, 1);
    let m = fdiv(11 * prior + 330, 325);
    (y, m, date - fixed_from_hijri(y, m, 1) + 1)
}
fn hijri_days(y: i64, m: i64) -> i64 {
    if m % 2 == 1 { 30 } else if m < 12 { 29 } else if fmod(14 + 11 * y, 30) < 11 { 30 } else { 29 }
}
const HIJRI_MONTHS: [&str; 12] = ["מוחרם", "צפר", "רביע אל-אוול", "רביע אל-ת׳אני", "ג׳ומאדא אל-אולא", "ג׳ומאדא אל-אח׳רה", "רג׳ב", "שעבאן", "רמדאן", "שוואל", "ד׳ו אל-קעדה", "ד׳ו אל-חג׳ה"];
const GREG_MONTHS: [&str; 12] = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const DAYS: [&str; 7] = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

/// a year of the common count as it is written: 0 and below are before it
fn ce_text(y: i64) -> String {
    if y > 0 { y.to_string() } else { format!("{} לפנה״ס", 1 - y) }
}
/// a Hebrew year in letters: with the thousands (ה׳תשפ״ז) or without (תשפ״ז)
pub fn heb_year_text(y: i64, thousands: bool) -> String {
    if y <= 0 {
        return y.to_string();
    }
    let k = y / 1000;
    let r = y % 1000;
    let rest = if r == 0 { String::new() } else { heb(r) };
    if !thousands || k == 0 {
        return if r == 0 { format!("{}׳", heb(k).trim_end_matches('׳')) } else { rest };
    }
    format!("{}׳{}", heb(k).trim_end_matches('׳'), rest)
}

/* ------------------------------------------------------------------ the counts of years */

/// the counts of years by the year from creation: (id, name, the year from creation that is their year 0, a note)
const ERAS: &[(&str, &str, i64, &str)] = &[
    ("yetzia", "ליציאת מצרים", 2448, "יציאת מצרים בשנת ב׳תמ״ח"),
    ("churban1", "לחורבן הבית הראשון", 3338, "החורבן בשנת ג׳של״ח, לפי סדר עולם"),
    ("shtarot", "לשטרות (למלכות יוון)", 3449, "המניין מתחיל בתשרי, כמנהג הגאונים"),
    ("churban2", "לחורבן הבית השני", 3828, "החורבן בשנת ג׳תתכ״ח, לפי סדר עולם"),
];

fn era_rows(am: i64) -> Vec<Value> {
    let mut v = vec![json!({"id": "briah", "name": "לבריאת העולם", "year": am, "text": heb_year_text(am, true)})];
    let ce = am - 3761;
    v.push(json!({"id": "ce", "name": "למניינם", "year": ce, "text": format!("{}/{}", ce_text(ce), ce_text(ce + 1)), "note": "השנה העברית מתחילה בסתיו, ולכן היא חלה בשתי שנים שלהם"}));
    for &(id, name, base, note) in ERAS {
        let n = am - base;
        if n > 0 {
            v.push(json!({"id": id, "name": name, "year": n, "text": format!("{} ({})", heb_year_text(n, true), n), "note": note}));
        }
    }
    let (h1, _, _) = hijri_from_fixed(heb_new_year(am));
    let (h2, _, _) = hijri_from_fixed(heb_new_year(am + 1) - 1);
    if h2 > 0 {
        let t = if h1 == h2 { h1.to_string() } else { format!("{}/{}", h1.max(1), h2) };
        v.push(json!({"id": "hijri", "name": "להג׳רה", "year": h2, "text": t, "note": "לפי החשבון הקבוע של שנות הירח"}));
    }
    v
}

/// a year written in one of the counts → the year from creation
fn am_of(era: &str, n: i64) -> Result<i64> {
    Ok(match era {
        "briah" => n,
        "ce" => n + 3760, // the year from creation that begins in the autumn of the year before … ends in the autumn of n
        "hijri" => heb_from_fixed(fixed_from_hijri(n, 1, 1)).0,
        _ => {
            let e = ERAS.iter().find(|e| e.0 == era).ok_or_else(|| anyhow!("אין מניין כזה"))?;
            n + e.2
        }
    })
}

/* ------------------------------------------------------------------ a day, from the window */

fn num(a: &Value, k: &str) -> Option<i64> {
    a.get(k).and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)).or_else(|| v.as_str().and_then(|s| s.trim().parse().ok())))
}

/// `{cal: h|g|j|i, y, m, d, eve}` → its fixed day (eve: after sunset, in a civil calendar the Hebrew day is the next)
fn fixed_of(a: &Value) -> Result<(i64, String)> {
    let cal = a.get("cal").and_then(|v| v.as_str()).unwrap_or("g").to_string();
    let (y, m, d) = (num(a, "y").ok_or_else(|| anyhow!("חסרה השנה"))?, num(a, "m").unwrap_or(1), num(a, "d").unwrap_or(1));
    let ok = match cal.as_str() {
        "h" => {
            if !(1..=9999).contains(&y) {
                return Err(anyhow!("שנה עברית בין 1 ל-9999"));
            }
            (1..=heb_last_month(y)).contains(&m) && d >= 1 && d <= heb_month_days(y, m)
        }
        "g" | "j" => (-4000..=6300).contains(&y) && (1..=12).contains(&m) && d >= 1 && d <= if cal == "g" { greg_days(y, m) } else { jul_days(y, m) },
        "i" => (1..=6000).contains(&y) && (1..=12).contains(&m) && d >= 1 && d <= hijri_days(y, m),
        _ => return Err(anyhow!("אין לוח כזה")),
    };
    if !ok {
        return Err(anyhow!("אין יום כזה בחודש הזה"));
    }
    let f = match cal.as_str() {
        "h" => fixed_from_heb(y, m, d),
        "g" => fixed_from_greg(y, m, d),
        "j" => fixed_from_jul(y, m, d),
        _ => fixed_from_hijri(y, m, d),
    };
    if f < HEB_EPOCH + 1 {
        return Err(anyhow!("היום הזה קודם לבריאת העולם"));
    }
    Ok((f, cal))
}

fn heb_text(y: i64, m: i64, d: i64) -> String {
    format!("{} {} {}", heb(d), heb_month_name(y, m), heb_year_text(y, false))
}

/// all that is known of one day
pub fn day_info(f: i64) -> Value {
    let (hy, hm, hd) = heb_from_fixed(f);
    let (gy, gm, gd) = greg_from_fixed(f);
    let (jy, jm, jd) = jul_from_fixed(f);
    let (iy, im, id) = hijri_from_fixed(f);
    let dow = fmod(f, 7) as usize;
    let greg = |y: i64, m: i64, d: i64| format!("{} ב{} {}", d, GREG_MONTHS[(m - 1) as usize], ce_text(y));
    let mut v = json!({
        "fixed": f,
        "dow": dow,
        "dowName": if dow == 6 { "שבת".to_string() } else { format!("יום {}", DAYS[dow]) },
        "h": {"y": hy, "m": hm, "d": hd, "text": heb_text(hy, hm, hd), "full": format!("{} {} {}", heb(hd), heb_month_name(hy, hm), heb_year_text(hy, true)), "leap": heb_leap(hy), "yearDays": heb_year_days(hy), "monthName": heb_month_name(hy, hm)},
        "g": {"y": gy, "m": gm, "d": gd, "text": greg(gy, gm, gd), "iso": if gy > 0 { format!("{:04}-{:02}-{:02}", gy, gm, gd) } else { String::new() }},
        "eras": era_rows(hy),
    });
    // before the reform the books count by the Julian calendar
    if f < reform() {
        v["j"] = json!({"y": jy, "m": jm, "d": jd, "text": greg(jy, jm, jd)});
    }
    if iy >= 1 {
        v["i"] = json!({"y": iy, "m": im, "d": id, "text": format!("{} ב{} {}", id, HIJRI_MONTHS[(im - 1) as usize], iy)});
    }
    v
}

/// `cal_info {cal, y, m, d, eve}`; with no year: today (`today: [y, m, d]` from the window's clock)
pub fn info(a: &Value) -> Result<Value> {
    let (f, cal) = fixed_of(a)?;
    let eve = a.get("eve").and_then(|v| v.as_bool()).unwrap_or(false) && cal != "h";
    if !eve {
        return Ok(day_info(f));
    }
    // after sunset: the civil day stays, the Hebrew day (and its count of years) is already the next
    let civil = day_info(f);
    let mut v = day_info(f + 1);
    for k in ["g", "j", "i"] {
        match civil.get(k) {
            Some(x) => v[k] = x.clone(),
            None => {
                v.as_object_mut().map(|o| o.remove(k));
            }
        }
    }
    v["dowName"] = json!(format!("{} בערב, ליל {}", civil["dowName"].as_str().unwrap_or(""), v["dowName"].as_str().unwrap_or("")));
    v["eve"] = json!(true);
    Ok(v)
}

/// `cal_months {cal, y}` → the months of that year, `[[m, name, days]]` in their order
pub fn months(a: &Value) -> Result<Value> {
    let cal = a.get("cal").and_then(|v| v.as_str()).unwrap_or("h");
    let y = num(a, "y").ok_or_else(|| anyhow!("חסרה השנה"))?;
    Ok(match cal {
        "h" => {
            if !(1..=9999).contains(&y) {
                return Err(anyhow!("שנה עברית בין 1 ל-9999"));
            }
            json!({"months": heb_months_in_order(y).into_iter().map(|m| json!([m, heb_month_name(y, m), heb_month_days(y, m)])).collect::<Vec<_>>(), "leap": heb_leap(y), "days": heb_year_days(y), "text": heb_year_text(y, true)})
        }
        "i" => json!({"months": (1..=12).map(|m| json!([m, HIJRI_MONTHS[(m - 1) as usize], hijri_days(y, m)])).collect::<Vec<_>>()}),
        "j" => json!({"months": (1..=12).map(|m| json!([m, GREG_MONTHS[(m - 1) as usize], jul_days(y, m)])).collect::<Vec<_>>()}),
        _ => json!({"months": (1..=12).map(|m| json!([m, GREG_MONTHS[(m - 1) as usize], greg_days(y, m)])).collect::<Vec<_>>()}),
    })
}

/// a Hebrew day moved by whole years / months (a day the month lacks becomes its last day;
/// Adar of a plain year is Adar II of a leap year and back, as the anniversary of a death is kept)
fn heb_add_months(y: i64, m: i64, n: i64) -> (i64, i64) {
    let (mut y, mut i) = (y, heb_months_in_order(y).iter().position(|&x| x == m).unwrap_or(0) as i64);
    i += n;
    loop {
        let len = heb_last_month(y);
        if i < 0 {
            y -= 1;
            i += heb_last_month(y);
        } else if i >= len {
            i -= len;
            y += 1;
        } else {
            break;
        }
    }
    (y, heb_months_in_order(y)[i as usize])
}
fn heb_same_day_in(y: i64, m: i64, d: i64, ny: i64) -> (i64, i64, i64) {
    let nm = match m {
        13 => 12 + heb_leap(ny) as i64,
        12 if heb_leap(y) => 12,
        12 => 12 + heb_leap(ny) as i64,
        _ => m,
    };
    (ny, nm, d.min(heb_month_days(ny, nm)))
}
fn civil_add(y: i64, m: i64, d: i64, months: i64, jul: bool) -> (i64, i64, i64) {
    let t = y * 12 + (m - 1) + months;
    let (ny, nm) = (fdiv(t, 12), fmod(t, 12) + 1);
    (ny, nm, d.min(if jul { jul_days(ny, nm) } else { greg_days(ny, nm) }))
}

/// `cal_add {date: {...}, n, unit: y|m|w|d, by: h|g}` → the day reached
pub fn add(a: &Value) -> Result<Value> {
    let (f, _) = fixed_of(a.get("date").ok_or_else(|| anyhow!("חסר תאריך"))?)?;
    let n = num(a, "n").unwrap_or(0);
    let unit = a.get("unit").and_then(|v| v.as_str()).unwrap_or("d");
    let by = a.get("by").and_then(|v| v.as_str()).unwrap_or("h");
    let r = match unit {
        "d" => f + n,
        "w" => f + 7 * n,
        "y" | "m" if by == "h" => {
            let (y, m, d) = heb_from_fixed(f);
            let (ny, nm, nd) = if unit == "y" {
                heb_same_day_in(y, m, d, y + n)
            } else {
                let (ny, nm) = heb_add_months(y, m, n);
                (ny, nm, d.min(heb_month_days(ny, nm)))
            };
            if !(1..=9999).contains(&ny) {
                return Err(anyhow!("מחוץ לטווח השנים"));
            }
            fixed_from_heb(ny, nm, nd)
        }
        "y" | "m" => {
            let jul = f < reform();
            let (y, m, d) = if jul { jul_from_fixed(f) } else { greg_from_fixed(f) };
            let (ny, nm, nd) = civil_add(y, m, d, if unit == "y" { 12 * n } else { n }, jul);
            if jul { fixed_from_jul(ny, nm, nd) } else { fixed_from_greg(ny, nm, nd) }
        }
        _ => return Err(anyhow!("אין יחידה כזאת")),
    };
    if r <= HEB_EPOCH {
        return Err(anyhow!("היום הזה קודם לבריאת העולם"));
    }
    Ok(day_info(r))
}

/// whole years, months and days from one Hebrew day to a later one
fn heb_ymd(a: i64, b: i64) -> (i64, i64, i64) {
    let (y1, m1, d1) = heb_from_fixed(a);
    let (y2, _, _) = heb_from_fixed(b);
    let mut years = y2 - y1;
    while years > 0 && {
        let (y, m, d) = heb_same_day_in(y1, m1, d1, y1 + years);
        fixed_from_heb(y, m, d) > b
    } {
        years -= 1;
    }
    let (by, bm, bd) = heb_same_day_in(y1, m1, d1, y1 + years);
    let base = fixed_from_heb(by, bm, bd);
    let mut months = 0;
    loop {
        let (ny, nm) = heb_add_months(by, bm, months + 1);
        if fixed_from_heb(ny, nm, bd.min(heb_month_days(ny, nm))) > b {
            break;
        }
        months += 1;
    }
    let (ny, nm) = heb_add_months(by, bm, months);
    let from = if months == 0 { base } else { fixed_from_heb(ny, nm, bd.min(heb_month_days(ny, nm))) };
    (years, months, b - from)
}
fn civil_ymd(a: i64, b: i64) -> (i64, i64, i64) {
    let (y1, m1, d1) = greg_from_fixed(a);
    let (y2, m2, _) = greg_from_fixed(b);
    let mut months = (y2 - y1) * 12 + (m2 - m1);
    let at = |n: i64| {
        let (y, m, d) = civil_add(y1, m1, d1, n, false);
        fixed_from_greg(y, m, d)
    };
    while months > 0 && at(months) > b {
        months -= 1;
    }
    (months / 12, months % 12, b - at(months))
}

/// `cal_diff {a: {...}, b: {...}}` → the time between two days
pub fn diff(a: &Value) -> Result<Value> {
    let (fa, _) = fixed_of(a.get("a").ok_or_else(|| anyhow!("חסר התאריך הראשון"))?)?;
    let (fb, _) = fixed_of(a.get("b").ok_or_else(|| anyhow!("חסר התאריך השני"))?)?;
    let (lo, hi) = (fa.min(fb), fa.max(fb));
    let (hy, hm, hd) = heb_ymd(lo, hi);
    let (gy, gm, gd) = civil_ymd(lo, hi);
    Ok(json!({
        "days": hi - lo,
        "weeks": [(hi - lo) / 7, (hi - lo) % 7],
        "h": [hy, hm, hd],
        "g": [gy, gm, gd],
        "later": fb >= fa,
        "a": day_info(fa),
        "b": day_info(fb),
    }))
}

/// `cal_year {era, n}` → the year from creation and its year in every count
pub fn year(a: &Value) -> Result<Value> {
    let era = a.get("era").and_then(|v| v.as_str()).unwrap_or("briah");
    let n = match a.get("n") {
        Some(Value::String(s)) if !s.trim().chars().all(|c| c.is_ascii_digit() || c == '-') => year_of_letters(s).ok_or_else(|| anyhow!("השנה אינה מובנת"))?,
        _ => num(a, "n").ok_or_else(|| anyhow!("חסרה השנה"))?,
    };
    let am = am_of(era, n)?;
    if !(1..=9999).contains(&am) {
        return Err(anyhow!("השנה מחוץ לטווח"));
    }
    let f = heb_new_year(am);
    Ok(json!({
        "am": am,
        "text": heb_year_text(am, true),
        "leap": heb_leap(am),
        "days": heb_year_days(am),
        "first": day_info(f),
        "last": day_info(heb_new_year(am + 1) - 1),
        "rows": era_rows(am),
    }))
}

/// a year written in letters: ה׳תשפ״ז, תשפ״ז (the fifth thousand is meant when none is written)
pub fn year_of_letters(s: &str) -> Option<i64> {
    let t: String = strip_all_marks(s).chars().filter(|c| !c.is_whitespace()).collect();
    let ch: Vec<char> = t.chars().collect();
    // a thousands letter: the first letter followed by a geresh and more letters
    if ch.len() >= 3 && matches!(ch[1], '׳' | '\'') && LETTERS.contains(&ch[0]) && val(ch[0]) < 10 {
        let rest: String = ch[2..].iter().collect();
        return Some(val(ch[0]) as i64 * 1000 + letters_value(&rest) as i64);
    }
    let v = letters_value(&t);
    if v == 0 {
        return None;
    }
    Some(if v < 1000 { 5000 + v as i64 } else { v as i64 })
}

/* ------------------------------------------------------------------ gematria */

const LETTERS: [char; 22] = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ', 'ק', 'ר', 'ש', 'ת'];
fn base_letter(c: char) -> char {
    match c {
        'ך' => 'כ',
        'ם' => 'מ',
        'ן' => 'נ',
        'ף' => 'פ',
        'ץ' => 'צ',
        _ => c,
    }
}
fn final_of(c: char) -> char {
    match c {
        'כ' => 'ך',
        'מ' => 'ם',
        'נ' => 'ן',
        'פ' => 'ף',
        'צ' => 'ץ',
        _ => c,
    }
}
fn ord(c: char) -> Option<usize> {
    LETTERS.iter().position(|&x| x == base_letter(c))
}
fn val(c: char) -> u32 {
    match ord(c) {
        Some(i) if i < 10 => i as u32 + 1,
        Some(i) if i < 19 => (i as u32 - 8) * 10,
        Some(i) => (i as u32 - 17) * 100,
        None => 0,
    }
}
fn letters_value(s: &str) -> u32 {
    s.chars().map(val).sum()
}
/// the names of the letters, for the מילוי
const NAMES: [&str; 22] = ["אלף", "בית", "גימל", "דלת", "הא", "וו", "זין", "חית", "טית", "יוד", "כף", "למד", "מם", "נון", "סמך", "עין", "פא", "צדי", "קוף", "ריש", "שין", "תו"];

pub const METHODS: &[(&str, &str, &str)] = &[
    ("std", "רגיל", "מספר הכרחי: א=1 … י=10 … ק=100 … ת=400"),
    ("big", "גדול", "האותיות הסופיות: ך=500 ם=600 ן=700 ף=800 ץ=900"),
    ("small", "קטן", "בלי האפסים: י=1, ק=1, ש=3 …"),
    ("ord", "סידורי", "מקום האות באלף־בית: א=1 … ת=22"),
    ("kolel", "עם הכולל", "הרגיל ועוד מספר המילים"),
    ("milui", "מילוי", "שם כל אות במלואו: א = אלף = 111"),
    ("atbash", "אתב״ש", "א↔ת, ב↔ש …: הערך של האותיות המוחלפות"),
    ("albam", "אלב״ם", "א↔ל, ב↔מ …: הערך של האותיות המוחלפות"),
];

/// the letters of a text, without niqqud, teamim and everything that is not a letter, word by word
pub fn words_of(s: &str) -> Vec<String> {
    strip_all_marks(s)
        .split(|c: char| !(('א'..='ת').contains(&c)))
        .filter(|w| !w.is_empty())
        .map(String::from)
        .collect()
}
/// a letter replaced by its pair: אתב״ש (i ↔ 21 − i) or אלב״ם (the first half ↔ the second)
fn swap(w: &str, atbash: bool) -> String {
    let n = w.chars().count();
    w.chars()
        .enumerate()
        .map(|(k, c)| match ord(c) {
            Some(i) => {
                let j = if atbash { 21 - i } else { (i + 11) % 22 };
                let x = LETTERS[j];
                if k + 1 == n { final_of(x) } else { x }
            }
            None => c,
        })
        .collect()
}
/// the value of words by a method (kolel adds the number of the words)
pub fn value(words: &[String], method: &str) -> u64 {
    let one = |w: &str| -> u64 {
        match method {
            "big" => w.chars().map(|c| match c { 'ך' => 500, 'ם' => 600, 'ן' => 700, 'ף' => 800, 'ץ' => 900, _ => val(c) as u64 }).sum(),
            "small" => w.chars().map(|c| { let v = val(c) as u64; if v >= 100 { v / 100 } else if v >= 10 { v / 10 } else { v } }).sum(),
            "ord" => w.chars().map(|c| ord(c).map(|i| i as u64 + 1).unwrap_or(0)).sum(),
            "milui" => w.chars().map(|c| ord(c).map(|i| letters_value(NAMES[i]) as u64).unwrap_or(0)).sum(),
            "atbash" => letters_value(&swap(w, true)) as u64,
            "albam" => letters_value(&swap(w, false)) as u64,
            _ => letters_value(w) as u64,
        }
    };
    words.iter().map(|w| one(w)).sum::<u64>() + if method == "kolel" { words.len() as u64 } else { 0 }
}

/// a number in letters, for any size: thousands before a geresh (5787 = ה׳תשפ״ז)
pub fn number_letters(n: u64) -> String {
    if n == 0 {
        return "0".into();
    }
    if n < 1000 {
        return heb(n as i64);
    }
    let (k, r) = (n / 1000, n % 1000);
    let head = number_letters(k).replace(['׳', '״'], "");
    if r == 0 { format!("{}׳", head) } else { format!("{}׳{}", head, heb(r as i64)) }
}

/// `gem {text}` → the value of the text in every method, and the letters when a number was written
pub fn gem(a: &Value) -> Result<Value> {
    let text = a.get("text").and_then(|v| v.as_str()).unwrap_or("").trim();
    if !text.is_empty() && text.chars().all(|c| c.is_ascii_digit() || c == ',') {
        let n: u64 = text.replace(',', "").parse().map_err(|_| anyhow!("המספר גדול מדי"))?;
        return Ok(json!({"number": n, "letters": number_letters(n)}));
    }
    let words = words_of(text);
    let rows: Vec<Value> = METHODS
        .iter()
        .map(|&(id, name, about)| {
            let v = value(&words, id);
            let mut r = json!({"id": id, "name": name, "about": about, "value": v, "letters": number_letters(v)});
            if id == "atbash" || id == "albam" {
                r["text"] = json!(words.iter().map(|w| swap(w, id == "atbash")).collect::<Vec<_>>().join(" "));
            }
            if id == "milui" {
                r["text"] = json!(words.iter().map(|w| w.chars().filter_map(|c| ord(c).map(|i| NAMES[i])).collect::<Vec<_>>().join(" ")).collect::<Vec<_>>().join(" · "));
            }
            r
        })
        .collect();
    let per: Vec<Value> = if words.len() > 1 { words.iter().take(60).map(|w| json!([w, value(std::slice::from_ref(w), "std")])).collect() } else { vec![] };
    Ok(json!({"words": words.len(), "rows": rows, "per": per}))
}

/* a sum with numbers in letters: תשפ״ז - תר״ח, ה׳תשפ״ז + 3, (ק + כ) * 2 */
#[derive(Debug, Clone, PartialEq)]
enum Tok {
    Num(f64),
    Op(char),
}
fn tokens(s: &str) -> Result<Vec<Tok>> {
    let s = strip_all_marks(s).replace(['״', '"'], "").replace(['×', 'x', 'X'], "*").replace(['÷', ':'], "/").replace(['−', '–'], "-");
    let ch: Vec<char> = s.chars().collect();
    let mut out = vec![];
    let mut i = 0;
    while i < ch.len() {
        let c = ch[i];
        if c.is_whitespace() || c == ',' {
            i += 1;
        } else if "+-*/()".contains(c) {
            out.push(Tok::Op(c));
            i += 1;
        } else if c.is_ascii_digit() || c == '.' {
            let st = i;
            while i < ch.len() && (ch[i].is_ascii_digit() || ch[i] == '.') {
                i += 1;
            }
            out.push(Tok::Num(ch[st..i].iter().collect::<String>().parse().map_err(|_| anyhow!("מספר לא תקין"))?));
        } else if ('א'..='ת').contains(&c) {
            let st = i;
            while i < ch.len() && (('א'..='ת').contains(&ch[i]) || ch[i] == '׳' || ch[i] == '\'') {
                i += 1;
            }
            let w: String = ch[st..i].iter().collect();
            // a thousands letter: ה׳תשפז
            let wc: Vec<char> = w.chars().collect();
            let v = if wc.len() >= 3 && matches!(wc[1], '׳' | '\'') && val(wc[0]) < 10 {
                val(wc[0]) as f64 * 1000.0 + letters_value(&wc[2..].iter().collect::<String>()) as f64
            } else {
                letters_value(&w) as f64
            };
            out.push(Tok::Num(v));
        } else {
            return Err(anyhow!("התו „{}” אינו מובן", c));
        }
    }
    // words side by side are one sum, as in a phrase: שלום עולם
    let mut joined: Vec<Tok> = vec![];
    for t in out {
        match (joined.last_mut(), &t) {
            (Some(Tok::Num(a)), Tok::Num(b)) => *a += b,
            _ => joined.push(t),
        }
    }
    Ok(joined)
}
struct Parser {
    t: Vec<Tok>,
    i: usize,
}
impl Parser {
    fn peek(&self) -> Option<&Tok> {
        self.t.get(self.i)
    }
    fn expr(&mut self) -> Result<f64> {
        let mut v = self.term()?;
        while let Some(Tok::Op(c @ ('+' | '-'))) = self.peek().cloned() {
            self.i += 1;
            let r = self.term()?;
            v = if c == '+' { v + r } else { v - r };
        }
        Ok(v)
    }
    fn term(&mut self) -> Result<f64> {
        let mut v = self.atom()?;
        loop {
            match self.peek().cloned() {
                Some(Tok::Op(c @ ('*' | '/'))) => {
                    self.i += 1;
                    let r = self.atom()?;
                    if c == '/' && r == 0.0 {
                        return Err(anyhow!("אין חלוקה באפס"));
                    }
                    v = if c == '*' { v * r } else { v / r };
                }
                _ => return Ok(v),
            }
        }
    }
    fn atom(&mut self) -> Result<f64> {
        match self.peek().cloned() {
            Some(Tok::Num(n)) => {
                self.i += 1;
                Ok(n)
            }
            Some(Tok::Op('-')) => {
                self.i += 1;
                Ok(-self.atom()?)
            }
            Some(Tok::Op('(')) => {
                self.i += 1;
                let v = self.expr()?;
                if self.peek() != Some(&Tok::Op(')')) {
                    return Err(anyhow!("חסר סוגר"));
                }
                self.i += 1;
                Ok(v)
            }
            _ => Err(anyhow!("החשבון אינו שלם")),
        }
    }
}
/// `gem_calc {expr}` → `{value, letters}`
pub fn calc(a: &Value) -> Result<Value> {
    let s = a.get("expr").and_then(|v| v.as_str()).unwrap_or("");
    let t = tokens(s)?;
    if t.is_empty() {
        return Err(anyhow!("אין מה לחשב"));
    }
    let mut p = Parser { t, i: 0 };
    let v = p.expr()?;
    if p.i < p.t.len() {
        return Err(anyhow!("החשבון אינו שלם"));
    }
    let whole = (v - v.round()).abs() < 1e-9;
    Ok(json!({
        "value": if whole { json!(v.round() as i64) } else { json!((v * 1e6).round() / 1e6) },
        "letters": if whole && v.round() >= 1.0 && v < 1e15 { number_letters(v.round() as u64) } else { String::new() },
    }))
}

/* ------------------------------------------------------------------ the same value in books */

fn tags() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r#"(?s)<i class="footnote">.*?</i>|<[^>]*>"#).unwrap())
}
/// what is not the words of the text: verse numbers (א), {פ} {ס}, [notes]
fn marks() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r"\([^()]{0,8}\)|\{[^{}]*\}|\[[^\[\]]{0,40}\]").unwrap())
}
fn heading() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r"(?is)^\s*<h([1-6])[^>]*>(.*?)</h[1-6]>").unwrap())
}

/// `gem_find {books: [src…], value, method, kind: word|phrase|verse, max, ms}`: like `text_grep`, a slice
/// of the books at a time. Words and phrases (2–5 words in a row, in one line) come once each with how many
/// times they were found and the first place: `[text, count, book index, line]`; verses (whole lines):
/// `[book index, line, heading, sub-heading, text]`. `done` = how many books were read.
pub fn find(data_dir: &Path, a: &Value) -> Result<Value> {
    let target = a.get("value").and_then(|v| v.as_u64()).filter(|&v| v > 0).ok_or_else(|| anyhow!("חסר המספר"))?;
    let method = a.get("method").and_then(|v| v.as_str()).unwrap_or("std");
    let kind = a.get("kind").and_then(|v| v.as_str()).unwrap_or("word");
    let max = a.get("max").and_then(|v| v.as_u64()).unwrap_or(2000) as usize;
    let budget = Duration::from_millis(a.get("ms").and_then(|v| v.as_u64()).unwrap_or(250));
    let books = a.get("books").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    let t0 = Instant::now();
    let mut done = 0;
    let mut seen: HashMap<String, usize> = HashMap::new();
    let mut found: Vec<Value> = vec![];
    for (k, src) in books.iter().enumerate() {
        if found.len() >= max || (k > 0 && t0.elapsed() >= budget) {
            break;
        }
        done = k + 1;
        let Ok(src) = booktext::Src::from_args(src) else { continue };
        let Ok(bt) = booktext::get(data_dir, &src) else { continue };
        let (mut head, mut head3) = (String::new(), String::new());
        for (l, line) in bt.text.split('\n').enumerate() {
            if found.len() >= max {
                break;
            }
            if let Some(c) = heading().captures(line) {
                let t = tags().replace_all(&c[2], "").trim().to_string();
                match &c[1] {
                    "1" => {}
                    "2" => {
                        head = t;
                        head3.clear();
                    }
                    _ => head3 = t,
                }
                continue;
            }
            let plain = tags().replace_all(line, "");
            let plain = marks().replace_all(&plain, " ");
            let words = words_of(&plain);
            if words.is_empty() {
                continue;
            }
            match kind {
                "verse" => {
                    if value(&words, method) == target {
                        found.push(json!([k, l, head, head3, plain.split_whitespace().collect::<Vec<_>>().join(" ")]));
                    }
                }
                "phrase" => {
                    for s in 0..words.len() {
                        let mut sum = 0;
                        for e in s..(s + 5).min(words.len()) {
                            sum += value(std::slice::from_ref(&words[e]), method);
                            if sum > target + 5 {
                                break;
                            }
                            if e > s && sum == target {
                                let t = words[s..=e].join(" ");
                                add_seen(&mut seen, &mut found, t, k, l);
                            }
                        }
                    }
                }
                _ => {
                    for w in &words {
                        if value(std::slice::from_ref(w), method) == target {
                            add_seen(&mut seen, &mut found, w.clone(), k, l);
                        }
                    }
                }
            }
        }
    }
    Ok(json!({"hits": found, "done": done}))
}
fn add_seen(seen: &mut HashMap<String, usize>, found: &mut Vec<Value>, t: String, k: usize, l: usize) {
    if let Some(&i) = seen.get(&t) {
        let c = found[i][1].as_u64().unwrap_or(1) + 1;
        found[i][1] = json!(c);
    } else {
        seen.insert(t.clone(), found.len());
        found.push(json!([t, 1, k, l]));
    }
}

/* ------------------------------------------------------------------ the commands */

pub fn call(data_dir: &Path, cmd: &str, a: &Value) -> Result<Value> {
    match cmd {
        "cal_info" => info(a),
        "cal_months" => months(a),
        "cal_diff" => diff(a),
        "cal_add" => add(a),
        "cal_year" => year(a),
        "gem" => gem(a),
        "gem_calc" => calc(a),
        "gem_find" => find(data_dir, a),
        _ => Err(anyhow!("פקודה לא מוכרת: {}", cmd)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn days_round_trip() {
        for f in (-1_000_000..1_200_000).step_by(37) {
            let (y, m, d) = greg_from_fixed(f);
            assert_eq!(fixed_from_greg(y, m, d), f);
            let (y, m, d) = jul_from_fixed(f);
            assert_eq!(fixed_from_jul(y, m, d), f);
            if f > HEB_EPOCH {
                let (y, m, d) = heb_from_fixed(f);
                assert_eq!(fixed_from_heb(y, m, d), f, "{} {} {}", y, m, d);
            }
            if f >= ISL_EPOCH {
                let (y, m, d) = hijri_from_fixed(f);
                assert_eq!(fixed_from_hijri(y, m, d), f);
            }
        }
        assert_eq!(fixed_from_greg(1, 1, 1), 1);
        assert_eq!(fmod(fixed_from_greg(2026, 12, 15), 7), 2); // a Tuesday
        assert_eq!(fixed_from_jul(1582, 10, 5), fixed_from_greg(1582, 10, 15));
        assert_eq!(fixed_from_jul(-3760, 10, 7), HEB_EPOCH);
    }

    #[test]
    fn known_days() {
        // the days checked against the calendars as they are printed
        let h = |y, m, d| heb_from_fixed(fixed_from_greg(y, m, d));
        assert_eq!(h(2026, 12, 15), (5787, 10, 5)); // ה׳ טבת תשפ״ז
        assert_eq!(h(2025, 9, 23), (5786, 7, 1)); // ראש השנה תשפ״ו
        assert_eq!(h(2024, 3, 24), (5784, 13, 14)); // פורים, אדר ב׳ תשפ״ד
        assert_eq!(h(2000, 1, 1), (5760, 10, 23));
        assert_eq!(h(1948, 5, 14), (5708, 2, 5));
        for y in [5700, 5784, 5785, 5786, 5787, 5790] {
            assert!(matches!(heb_year_days(y), 353 | 354 | 355 | 383 | 384 | 385));
            // Rosh Hashana never falls on Sunday, Wednesday or Friday
            assert!(![0, 3, 5].contains(&fmod(heb_new_year(y), 7)), "{}", y);
        }
        assert_eq!(hijri_from_fixed(fixed_from_greg(2026, 12, 15)).0, 1448);
    }

    #[test]
    fn years_and_letters() {
        assert_eq!(heb_year_text(5787, true), "ה׳תשפ״ז");
        assert_eq!(heb_year_text(5787, false), "תשפ״ז");
        assert_eq!(year_of_letters("ה׳תשפ״ז"), Some(5787));
        assert_eq!(year_of_letters("תשפ\"ז"), Some(5787));
        assert_eq!(number_letters(5787), "ה׳תשפ״ז");
        assert_eq!(number_letters(15), "ט״ו");
        assert_eq!(number_letters(1000), "א׳");
        let r = year(&json!({"era": "churban2", "n": 1957})).unwrap();
        assert_eq!(r["am"], 5785);
        let r = year(&json!({"era": "ce", "n": 2026})).unwrap();
        assert_eq!(r["am"], 5786);
    }

    #[test]
    fn diff_and_add() {
        let g = |y, m, d| json!({"cal": "g", "y": y, "m": m, "d": d});
        let r = diff(&json!({"a": g(2000, 1, 1), "b": g(2026, 12, 15)})).unwrap();
        assert_eq!(r["g"], json!([26, 11, 14]));
        assert_eq!(r["days"], fixed_from_greg(2026, 12, 15) - fixed_from_greg(2000, 1, 1));
        let h = |y, m, d| json!({"cal": "h", "y": y, "m": m, "d": d});
        let r = diff(&json!({"a": h(5784, 7, 1), "b": h(5787, 7, 1)})).unwrap();
        assert_eq!(r["h"], json!([3, 0, 0]));
        let r = add(&json!({"date": h(5784, 13, 14), "n": 1, "unit": "y", "by": "h"})).unwrap();
        assert_eq!((r["h"]["m"].as_i64(), r["h"]["d"].as_i64()), (Some(12), Some(14))); // Adar II → Adar
        let r = add(&json!({"date": h(5787, 6, 29), "n": 1, "unit": "m", "by": "h"})).unwrap();
        assert_eq!((r["h"]["y"].as_i64(), r["h"]["m"].as_i64()), (Some(5788), Some(7)));
        assert!(info(&json!({"cal": "h", "y": 5786, "m": 13, "d": 1})).is_err()); // a plain year
        let r = info(&json!({"cal": "g", "y": 2026, "m": 12, "d": 15, "eve": true})).unwrap();
        assert_eq!((r["h"]["d"].as_i64(), r["g"]["d"].as_i64()), (Some(6), Some(15)));
        assert_eq!(r["dowName"], "יום שלישי בערב, ליל יום רביעי");
    }

    #[test]
    fn gematria() {
        let w = words_of("בְּרֵאשִׁית");
        assert_eq!(value(&w, "std"), 913);
        assert_eq!(value(&words_of("אמן"), "big"), 741);
        assert_eq!(value(&words_of("יהוה"), "small"), 17);
        assert_eq!(value(&words_of("תת"), "ord"), 44);
        assert_eq!(value(&words_of("א"), "milui"), 111);
        assert_eq!(value(&words_of("אב גד"), "kolel"), 12);
        assert_eq!(swap("אב", true), "תש");
        assert_eq!(swap("בבל", true), "ששך");
        assert_eq!(swap("אל", false), "לא");
        assert_eq!(calc(&json!({"expr": "תשפ\"ז - תר\"ח"})).unwrap()["value"], 179);
        assert_eq!(calc(&json!({"expr": "ה'תשפז + 3"})).unwrap()["letters"], "ה׳תש״צ");
        assert_eq!(calc(&json!({"expr": "(ק + כ) * 2"})).unwrap()["value"], 240);
        assert!(calc(&json!({"expr": "5 / 0"})).is_err());
        assert_eq!(gem(&json!({"text": "26"})).unwrap()["letters"], "כ״ו");
    }
}
