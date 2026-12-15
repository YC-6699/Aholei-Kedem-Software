//! Calendars from outside, and ours to them, in the iCalendar form (RFC 5545) every calendar program knows.
//!
//! - `cal_ics {url, from, to, force?}`: a calendar's private iCal address (Google: Settings → the calendar →
//!   "Secret address in iCal format") is read, kept in `<data>/calendar/ics` (read again after 15 minutes, or when
//!   asked; when the network fails the kept copy serves) and its events between `from` and `to` are answered,
//!   repeating events unfolded.
//! - `cal_export {path, from, years, events, holidays, …}`: our days as an .ics file, to be imported into Google
//!   Calendar or any other: the user's own days (a Hebrew date falls on a different day every year, so each year is
//!   written out) and, if asked, the festivals and the portions.
use super::*;
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::time::{Duration, SystemTime};

const RD_1970: i64 = 719163;

#[derive(Clone, Debug)]
struct Stamp {
    rd: i64,
    min: Option<i64>, // None = a whole day
    utc: bool,
}
fn parse_stamp(v: &str) -> Option<Stamp> {
    let v = v.trim();
    let date = v.get(0..8)?;
    let rd = fixed_from_greg(date.get(0..4)?.parse().ok()?, date.get(4..6)?.parse().ok()?, date.get(6..8)?.parse().ok()?);
    if v.len() >= 13 && v.as_bytes()[8] == b'T' {
        let hh: i64 = v.get(9..11)?.parse().ok()?;
        let mm: i64 = v.get(11..13)?.parse().ok()?;
        Some(Stamp { rd, min: Some(hh * 60 + mm), utc: v.ends_with('Z') })
    } else {
        Some(Stamp { rd, min: None, utc: false })
    }
}

#[derive(Default, Clone)]
struct Ev {
    uid: String,
    summary: String,
    location: String,
    start: Option<Stamp>,
    end: Option<Stamp>,
    rrule: String,
    exdates: Vec<i64>,
    recurrence_id: Option<i64>,
    cancelled: bool,
}

fn unescape(s: &str) -> String {
    s.replace("\\n", "\n").replace("\\N", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")
}

fn parse(text: &str) -> (String, Vec<Ev>) {
    // unfold the lines that go on in the next line (which then begins with a space or a tab)
    let mut lines: Vec<String> = Vec::new();
    for l in text.split('\n') {
        let l = l.strip_suffix('\r').unwrap_or(l);
        if (l.starts_with(' ') || l.starts_with('\t')) && !lines.is_empty() {
            lines.last_mut().unwrap().push_str(&l[1..]);
        } else {
            lines.push(l.to_string());
        }
    }
    let mut name = String::new();
    let mut out = Vec::new();
    let mut cur: Option<Ev> = None;
    let mut depth = 0; // inside a VALARM etc.
    for l in lines {
        let Some((k, v)) = l.split_once(':') else { continue };
        let (key, _params) = k.split_once(';').unwrap_or((k, ""));
        match (key.to_ascii_uppercase().as_str(), v) {
            ("BEGIN", "VEVENT") => cur = Some(Ev::default()),
            ("END", "VEVENT") => {
                if let Some(e) = cur.take() {
                    out.push(e);
                }
            }
            ("BEGIN", _) if cur.is_some() => depth += 1,
            ("END", _) if cur.is_some() => depth -= 1,
            ("X-WR-CALNAME", _) if cur.is_none() => name = unescape(v),
            (key, _) if depth == 0 => {
                if let Some(e) = cur.as_mut() {
                    match key {
                        "UID" => e.uid = v.to_string(),
                        "SUMMARY" => e.summary = unescape(v),
                        "LOCATION" => e.location = unescape(v),
                        "DTSTART" => e.start = parse_stamp(v),
                        "DTEND" => e.end = parse_stamp(v),
                        "RRULE" => e.rrule = v.to_string(),
                        "EXDATE" => e.exdates.extend(v.split(',').filter_map(parse_stamp).map(|s| s.rd)),
                        "RECURRENCE-ID" => e.recurrence_id = parse_stamp(v).map(|s| s.rd),
                        "STATUS" => e.cancelled = v.eq_ignore_ascii_case("CANCELLED"),
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }
    (name, out)
}

const WD: [&str; 7] = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/// The days an event happens on, from its start, until `to` (and its own end: COUNT / UNTIL)
fn occurrences(e: &Ev, to: i64) -> Vec<i64> {
    let Some(s) = &e.start else { return vec![] };
    if e.rrule.is_empty() {
        return vec![s.rd];
    }
    let mut freq = "";
    let mut interval = 1i64;
    let mut count: Option<i64> = None;
    let mut until: Option<i64> = None;
    let mut byday: Vec<(i64, i64)> = Vec::new(); // (nth, weekday); nth 0 = every
    let mut bymonthday: Vec<i64> = Vec::new();
    for part in e.rrule.split(';') {
        let Some((k, v)) = part.split_once('=') else { continue };
        match k {
            "FREQ" => freq = v,
            "INTERVAL" => interval = v.parse().unwrap_or(1).max(1),
            "COUNT" => count = v.parse().ok(),
            "UNTIL" => until = parse_stamp(v).map(|s| s.rd),
            "BYDAY" => {
                for d in v.split(',') {
                    let (n, w) = d.split_at(d.len().saturating_sub(2));
                    if let Some(wi) = WD.iter().position(|x| *x == w) {
                        byday.push((n.parse().unwrap_or(0), wi as i64));
                    }
                }
            }
            "BYMONTHDAY" => bymonthday = v.split(',').filter_map(|x| x.parse().ok()).collect(),
            _ => {}
        }
    }
    let end = until.map(|u| u.min(to)).unwrap_or(to);
    let mut out = Vec::new();
    let mut n = 0i64;
    let mut push = |rd: i64, out: &mut Vec<i64>| -> bool {
        if rd < s.rd {
            return true;
        }
        if rd > end {
            return false;
        }
        n += 1;
        if let Some(c) = count {
            if n > c {
                return false;
            }
        }
        out.push(rd);
        true
    };
    let (sy, sm, sd) = greg_from_fixed(s.rd);
    let mut guard = 0;
    match freq {
        "DAILY" => {
            let mut rd = s.rd;
            while push(rd, &mut out) && guard < 20000 {
                rd += interval;
                guard += 1;
            }
        }
        "WEEKLY" => {
            let days: Vec<i64> = if byday.is_empty() { vec![dow(s.rd)] } else { byday.iter().map(|x| x.1).collect() };
            let mut week = on_or_before(1, s.rd); // weeks start on Monday (the default WKST)
            'w: while guard < 5000 {
                let mut ds: Vec<i64> = days.iter().map(|d| week + (d - 1).rem_euclid(7)).collect();
                ds.sort();
                for rd in ds {
                    if !push(rd, &mut out) {
                        break 'w;
                    }
                }
                week += 7 * interval;
                guard += 1;
            }
        }
        "MONTHLY" => {
            let (mut y, mut m) = (sy, sm);
            'm: while guard < 3000 {
                let len = greg_month_len(y, m);
                let mut ds: Vec<i64> = Vec::new();
                if !byday.is_empty() {
                    for &(nth, wd) in &byday {
                        let all: Vec<i64> = (1..=len).map(|d| fixed_from_greg(y, m, d)).filter(|rd| dow(*rd) == wd).collect();
                        if nth == 0 {
                            ds.extend(all);
                        } else if nth > 0 {
                            ds.extend(all.get((nth - 1) as usize));
                        } else {
                            ds.extend(all.len().checked_sub((-nth) as usize).and_then(|i| all.get(i)));
                        }
                    }
                } else {
                    let list = if bymonthday.is_empty() { vec![sd] } else { bymonthday.clone() };
                    for d in list {
                        let d = if d < 0 { len + 1 + d } else { d };
                        if (1..=len).contains(&d) {
                            ds.push(fixed_from_greg(y, m, d));
                        }
                    }
                }
                ds.sort();
                for rd in ds {
                    if !push(rd, &mut out) {
                        break 'm;
                    }
                }
                m += interval;
                while m > 12 {
                    m -= 12;
                    y += 1;
                }
                if fixed_from_greg(y, m, 1) > end {
                    break;
                }
                guard += 1;
            }
        }
        "YEARLY" => {
            let mut y = sy;
            while guard < 500 {
                if sd <= greg_month_len(y, sm) && !push(fixed_from_greg(y, sm, sd), &mut out) {
                    break;
                }
                y += interval;
                if fixed_from_greg(y, 1, 1) > end {
                    break;
                }
                guard += 1;
            }
        }
        _ => out.push(s.rd),
    }
    out
}

fn cache_dir(data_dir: &Path) -> std::path::PathBuf {
    data_dir.join("calendar").join("ics")
}
fn key_of(url: &str) -> String {
    let h = Sha256::digest(url.as_bytes());
    h.iter().take(8).map(|b| format!("{b:02x}")).collect()
}

fn download(url: &str) -> Result<String> {
    let url = url.trim();
    let url = if let Some(r) = url.strip_prefix("webcal://") { format!("https://{r}") } else { url.to_string() };
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err(anyhow!("כתובת לא תקינה"));
    }
    let mut res = crate::packget::agent()
        .get(&url)
        .header("User-Agent", concat!("ohalei-kedem/", env!("CARGO_PKG_VERSION")))
        .call()
        .map_err(|e| anyhow!("אין חיבור לאינטרנט, או שהשרת לא ענה ({e})"))?;
    match res.status().as_u16() {
        200..=299 => {}
        401 | 403 | 404 => return Err(anyhow!("הלוח לא נמצא בכתובת הזאת (ייתכן שהכתובת הסודית הוחלפה)")),
        s => return Err(anyhow!("השרת החזיר שגיאה {s}")),
    }
    let text = res.body_mut().with_config().limit(64 * 1024 * 1024).read_to_string()?;
    if !text.contains("BEGIN:VCALENDAR") {
        return Err(anyhow!("הכתובת אינה של לוח בתבנית iCal"));
    }
    Ok(text)
}

pub fn fetch(data_dir: &Path, a: &Value) -> Result<Value> {
    let url = a.get("url").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסרה כתובת"))?;
    let from = a.get("from").and_then(|v| v.as_str()).and_then(parse_iso).ok_or_else(|| anyhow!("תאריך לא תקין"))?;
    let to = a.get("to").and_then(|v| v.as_str()).and_then(parse_iso).ok_or_else(|| anyhow!("תאריך לא תקין"))?;
    let force = a.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
    let dir = cache_dir(data_dir);
    let file = dir.join(format!("{}.ics", key_of(url)));
    let age = std::fs::metadata(&file).and_then(|m| m.modified()).ok().and_then(|t| SystemTime::now().duration_since(t).ok());
    let mut error = Value::Null;
    let text = if !force && age.is_some_and(|a| a < Duration::from_secs(15 * 60)) {
        std::fs::read_to_string(&file)?
    } else {
        match download(url) {
            Ok(t) => {
                std::fs::create_dir_all(&dir)?;
                let tmp = file.with_extension("part");
                std::fs::write(&tmp, &t)?;
                std::fs::rename(&tmp, &file)?;
                t
            }
            Err(e) => {
                error = json!(e.to_string());
                std::fs::read_to_string(&file).unwrap_or_default()
            }
        }
    };
    let fetched = std::fs::metadata(&file).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64);
    let (name, _) = parse(&text);
    let out = expand_text(&text, from, to);
    Ok(json!({ "name": name, "events": out, "fetched": fetched, "error": error }))
}

/// The events of an iCal text between the days from and to (a day more each way), repeats unfolded
pub fn expand_text(text: &str, from: i64, to: i64) -> Vec<Value> {
    let (_, evs) = parse(text);
    // an instance moved or changed on its own (RECURRENCE-ID) replaces the day it had in its series
    let moved: HashSet<(String, i64)> = evs.iter().filter_map(|e| e.recurrence_id.map(|r| (e.uid.clone(), r))).collect();
    let mut out = Vec::new();
    for e in &evs {
        if e.cancelled {
            continue;
        }
        let Some(s) = &e.start else { continue };
        // a timed event in UTC may fall on the day before or after in the user's zone: one day more each way
        for rd in occurrences(e, to + 1) {
            if rd < from - 1 || e.exdates.contains(&rd) || (e.recurrence_id.is_none() && moved.contains(&(e.uid.clone(), rd))) {
                continue;
            }
            let span = match (&e.end, s.min) {
                (Some(en), None) => (en.rd - s.rd).max(1),
                _ => 1,
            };
            let mut o = json!({ "t": e.summary, "date": iso(rd), "days": span });
            if !e.location.is_empty() {
                o["loc"] = json!(e.location);
            }
            if let Some(m) = s.min {
                if s.utc {
                    o["utc"] = json!(((rd - RD_1970) * 1440 + m) * 60000);
                } else {
                    o["time"] = json!(format!("{:02}:{:02}", m / 60, m % 60));
                }
                if let Some(en) = &e.end {
                    if let Some(em) = en.min {
                        let len = (en.rd - s.rd) * 1440 + em - m;
                        o["mins"] = json!(len);
                    }
                }
            }
            out.push(o);
        }
    }
    out
}
#[cfg(test)]
pub fn tests_parse(text: &str) -> (String, Vec<String>) {
    let (n, e) = parse(text);
    (n, e.into_iter().map(|e| e.summary).collect())
}

fn esc(s: &str) -> String {
    s.replace('\\', "\\\\").replace(';', "\\;").replace(',', "\\,").replace('\n', "\\n")
}
/// lines of at most 75 bytes, the rest on lines that begin with a space
fn fold(line: &str, out: &mut String) {
    let mut n = 0;
    for c in line.chars() {
        if n + c.len_utf8() > 74 {
            out.push_str("\r\n ");
            n = 1;
        }
        out.push(c);
        n += c.len_utf8();
    }
    out.push_str("\r\n");
}
fn ymd(rd: i64) -> String {
    let (y, m, d) = greg_from_fixed(rd);
    format!("{y:04}{m:02}{d:02}")
}

pub fn export(a: &Value) -> Result<Value> {
    let path = a.get("path").and_then(|v| v.as_str()).ok_or_else(|| anyhow!("לא נבחר קובץ"))?;
    let from = a.get("from").and_then(|v| v.as_str()).and_then(parse_iso).ok_or_else(|| anyhow!("תאריך לא תקין"))?;
    let years = a.get("years").and_then(|v| v.as_i64()).unwrap_or(10).clamp(1, 50);
    let holidays = a.get("holidays").and_then(|v| v.as_bool()).unwrap_or(false);
    let parasha = a.get("parasha").and_then(|v| v.as_bool()).unwrap_or(false);
    let hdate = a.get("hdate").and_then(|v| v.as_bool()).unwrap_or(false);
    let name = a.get("name").and_then(|v| v.as_str()).unwrap_or("לוח עברי");
    let mut o = Opts::from(a);
    o.learn = vec![];
    let mut yc = holidays::YearCache::default();
    let to = fixed_from_greg(greg_from_fixed(from).0 + years, greg_from_fixed(from).1, 1);
    let mut s = String::new();
    for l in ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hebrew calendar//HE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"] {
        fold(l, &mut s);
    }
    fold(&format!("X-WR-CALNAME:{}", esc(name)), &mut s);
    let stamp = {
        let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
        let rd = RD_1970 + now / 86400;
        let t = now % 86400;
        format!("{}T{:02}{:02}{:02}Z", ymd(rd), t / 3600, t / 60 % 60, t % 60)
    };
    let mut n = 0;
    let mut add = |rd: i64, title: &str, desc: &str, s: &mut String| {
        let uid = {
            let h = Sha256::digest(format!("{rd}|{title}").as_bytes());
            h.iter().take(10).map(|b| format!("{b:02x}")).collect::<String>()
        };
        fold("BEGIN:VEVENT", s);
        fold(&format!("UID:{uid}@hebrew-calendar"), s);
        fold(&format!("DTSTAMP:{stamp}"), s);
        fold(&format!("DTSTART;VALUE=DATE:{}", ymd(rd)), s);
        fold(&format!("DTEND;VALUE=DATE:{}", ymd(rd + 1)), s);
        fold(&format!("SUMMARY:{}", esc(title)), s);
        if !desc.is_empty() {
            fold(&format!("DESCRIPTION:{}", esc(desc)), s);
        }
        fold("TRANSP:TRANSPARENT", s);
        fold("END:VEVENT", s);
        n += 1;
    };
    for rd in from..to {
        let ht = hebrew_text(rd);
        for ev in holidays::personal(rd, &o.events) {
            let t = ev["t"].as_str().unwrap_or("");
            add(rd, t, &format!("{}{}", ht, ev["note"].as_str().map(|n| format!("\n{n}")).unwrap_or_default()), &mut s);
        }
        if holidays {
            for (t, k) in yc.items(rd, &o) {
                if k != "info" && k != "erev" {
                    add(rd, &t, &ht, &mut s);
                }
            }
        }
        if parasha && dow(rd) == 6 {
            if let Some(p) = parasha::of(rd, o.israel) {
                add(rd, &format!("פרשת {p}"), &ht, &mut s);
            }
        }
        if hdate {
            add(rd, &ht, "", &mut s);
        }
    }
    fold("END:VCALENDAR", &mut s);
    let p = Path::new(path);
    let tmp = p.with_extension("ics.part");
    std::fs::write(&tmp, s.as_bytes())?;
    std::fs::rename(&tmp, p)?;
    Ok(json!({ "ok": true, "events": n, "path": path }))
}
