//! The times of the day for a place, by the opinions. The sun's place is the NOAA formula (Jean Meeus); a time
//! "in degrees" is the moment the sun's centre is that many degrees below the horizon. Times are answered as UTC
//! milliseconds: the window writes them in the place's own time zone.
use super::*;

const RD_1970: i64 = 719163;

fn rad(d: f64) -> f64 {
    d.to_radians()
}
fn deg(r: f64) -> f64 {
    r.to_degrees()
}
/// (equation of time in minutes, declination in degrees) at the Julian century t
fn sun(t: f64) -> (f64, f64) {
    let l0 = (280.46646 + t * (36000.76983 + 0.0003032 * t)).rem_euclid(360.0);
    let m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    let e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    let c = rad(m).sin() * (1.914602 - t * (0.004817 + 0.000014 * t)) + rad(2.0 * m).sin() * (0.019993 - 0.000101 * t) + rad(3.0 * m).sin() * 0.000289;
    let omega = 125.04 - 1934.136 * t;
    let app = l0 + c - 0.00569 - 0.00478 * rad(omega).sin();
    let obl0 = 23.0 + (26.0 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0;
    let obl = obl0 + 0.00256 * rad(omega).cos();
    let decl = deg((rad(obl).sin() * rad(app).sin()).asin());
    let y = (rad(obl) / 2.0).tan().powi(2);
    let eq = 4.0
        * deg(y * (2.0 * rad(l0)).sin() - 2.0 * e * rad(m).sin() + 4.0 * e * y * rad(m).sin() * (2.0 * rad(l0)).cos()
            - 0.5 * y * y * (4.0 * rad(l0)).sin()
            - 1.25 * e * e * (2.0 * rad(m)).sin());
    (eq, decl)
}
fn century(rd: i64, minutes: f64) -> f64 {
    let jd = rd as f64 + 1721424.5 + minutes / 1440.0;
    (jd - 2451545.0) / 36525.0
}
/// Solar noon of the day, minutes after 0:00 UTC
fn noon(rd: i64, lon: f64) -> f64 {
    let mut t = 720.0 - 4.0 * lon;
    for _ in 0..3 {
        let (eq, _) = sun(century(rd, t));
        t = 720.0 - 4.0 * lon - eq;
    }
    t
}
/// The moment the sun's centre is at `zenith` degrees from the point overhead, in the morning or the evening
fn at_zenith(rd: i64, lat: f64, lon: f64, zenith: f64, morning: bool) -> Option<f64> {
    let mut t = noon(rd, lon) + if morning { -360.0 } else { 360.0 };
    for _ in 0..4 {
        let (eq, decl) = sun(century(rd, t));
        let c = rad(zenith).cos() / (rad(lat).cos() * rad(decl).cos()) - rad(lat).tan() * rad(decl).tan();
        if !(-1.0..=1.0).contains(&c) {
            return None; // the sun never gets there that day (summer nights far north)
        }
        let ha = deg(c.acos());
        let n = 720.0 - 4.0 * lon - eq;
        t = if morning { n - 4.0 * ha } else { n + 4.0 * ha };
    }
    Some(t)
}

pub struct Place {
    pub lat: f64,
    pub lon: f64,
    pub elev: f64,
}

/// All the times of the day rd: (id, name, minutes after 0:00 UTC of that day)
pub fn times(rd: i64, p: &Place) -> Vec<(&'static str, &'static str, Option<f64>)> {
    let (lat, lon) = (p.lat, p.lon);
    let z = |deg_below: f64, m: bool| at_zenith(rd, lat, lon, 90.0 + deg_below, m);
    let dip = if p.elev > 0.0 { deg((6356.9 / (6356.9 + p.elev / 1000.0)).acos()) } else { 0.0 };
    let rise = z(0.833, true);
    let set = z(0.833, false);
    let rise_v = z(0.833 + dip, true);
    let set_v = z(0.833 + dip, false);
    let chatzot = noon(rd, lon);
    let a16 = z(16.1, true);
    let t16 = z(16.1, false);
    let gra = |h: f64| -> Option<f64> { Some(rise? + (set? - rise?) * h / 12.0) };
    let day72 = |h: f64| -> Option<f64> { Some(rise? - 72.0 + (set? - rise? + 144.0) * h / 12.0) };
    let day16 = |h: f64| -> Option<f64> { Some(a16? + (t16? - a16?) * h / 12.0) };
    let zman_min = |n: f64| -> Option<f64> { Some((set? - rise?) / 720.0 * n) }; // n minutes zmaniyot
    let mincha_g = gra(6.5).map(|g| g.max(chatzot + 30.0));
    vec![
        ("alot90", "עלות השחר (90 דקות במעלות, 19.8°)", z(19.8, true)),
        ("alot72", "עלות השחר (72 דקות במעלות, 16.1°)", a16),
        ("alot72f", "עלות השחר (72 דקות לפני הנץ)", rise.map(|r| r - 72.0)),
        ("alot72z", "עלות השחר (72 דקות זמניות)", (|| Some(rise? - zman_min(72.0)?))()),
        ("misheyakir115", "משיכיר (11.5°)", z(11.5, true)),
        ("misheyakir102", "משיכיר (10.2°)", z(10.2, true)),
        ("netz", "הנץ החמה (מישורי)", rise),
        ("netzv", "הנץ החמה (לפי גובה המקום)", rise_v),
        ("shma_mga", "סוף זמן קריאת שמע – מג״א (72 דקות)", day72(3.0)),
        ("shma_mga16", "סוף זמן קריאת שמע – מג״א (16.1°)", day16(3.0)),
        ("shma_gra", "סוף זמן קריאת שמע – גר״א", gra(3.0)),
        ("tfila_mga", "סוף זמן תפילה – מג״א (72 דקות)", day72(4.0)),
        ("tfila_mga16", "סוף זמן תפילה – מג״א (16.1°)", day16(4.0)),
        ("tfila_gra", "סוף זמן תפילה – גר״א", gra(4.0)),
        ("chatzot", "חצות היום", Some(chatzot)),
        ("mincha_g", "מנחה גדולה", mincha_g),
        ("mincha_k", "מנחה קטנה", gra(9.5)),
        ("plag", "פלג המנחה (גר״א)", gra(10.75)),
        ("plag_mga", "פלג המנחה (מג״א, 72 דקות)", day72(10.75)),
        ("shkia", "שקיעה (מישורית)", set),
        ("shkiav", "שקיעה (לפי גובה המקום)", set_v),
        ("tzeit7", "צאת הכוכבים (7.083°, שלושה כוכבים בינוניים)", z(7.083, false)),
        ("tzeit85", "צאת הכוכבים (8.5°)", z(8.5, false)),
        ("tzeit135z", "צאת הכוכבים (13.5 דקות זמניות)", (|| Some(set? + zman_min(13.5)?))()),
        ("tzeit18", "צאת הכוכבים (18 דקות)", set.map(|s| s + 18.0)),
        ("tzeit20", "צאת הכוכבים (20 דקות)", set.map(|s| s + 20.0)),
        ("rt72", "צאת הכוכבים לרבנו תם (72 דקות)", set.map(|s| s + 72.0)),
        ("rt72z", "צאת הכוכבים לרבנו תם (72 דקות זמניות)", (|| Some(set? + zman_min(72.0)?))()),
        ("rt16", "צאת הכוכבים לרבנו תם (16.1°)", t16),
        ("chatzotl", "חצות הלילה", Some(chatzot + 720.0)),
    ]
}

/// {date, lat, lon, elev} → {times: [{id, name, t}], len: the length of an hour zmanit (GRA) in minutes}
pub fn day(a: &Value) -> Result<Value> {
    let rd = a.get("date").and_then(|v| v.as_str()).and_then(parse_iso).ok_or_else(|| anyhow!("תאריך לא תקין"))?;
    let f = |k: &str| a.get(k).and_then(|v| v.as_f64());
    let p = Place { lat: f("lat").ok_or_else(|| anyhow!("חסר מיקום"))?, lon: f("lon").ok_or_else(|| anyhow!("חסר מיקום"))?, elev: f("elev").unwrap_or(0.0) };
    let base = (rd - RD_1970) as f64 * 86400000.0;
    let list = times(rd, &p);
    let get = |id: &str| list.iter().find(|x| x.0 == id).and_then(|x| x.2);
    let hour = match (get("netz"), get("shkia")) {
        (Some(r), Some(s)) => Some((s - r) / 12.0),
        _ => None,
    };
    Ok(json!({
        "times": list.iter().map(|(id, name, t)| json!({ "id": id, "name": name, "t": t.map(|m| (base + m * 60000.0).round() as i64) })).collect::<Vec<_>>(),
        "hour": hour,
    }))
}

/// The places offered (the user may also give his own): name, latitude, longitude, height in metres, time zone,
/// minutes before sunset for the candles (as is common there; the user may change it)
pub const PLACES: &[(&str, f64, f64, f64, &str, i64)] = &[
    ("ירושלים", 31.7780, 35.2354, 754.0, "Asia/Jerusalem", 40),
    ("בני ברק", 32.0807, 34.8338, 40.0, "Asia/Jerusalem", 22),
    ("תל אביב", 32.0853, 34.7818, 20.0, "Asia/Jerusalem", 22),
    ("פתח תקווה", 32.0840, 34.8878, 50.0, "Asia/Jerusalem", 40),
    ("חיפה", 32.7940, 34.9896, 50.0, "Asia/Jerusalem", 30),
    ("בית שמש", 31.7470, 34.9881, 300.0, "Asia/Jerusalem", 40),
    ("ביתר עילית", 31.6960, 35.1153, 750.0, "Asia/Jerusalem", 40),
    ("מודיעין עילית", 31.9330, 35.0420, 300.0, "Asia/Jerusalem", 30),
    ("אלעד", 32.0520, 34.9510, 150.0, "Asia/Jerusalem", 30),
    ("אשדוד", 31.8014, 34.6435, 30.0, "Asia/Jerusalem", 22),
    ("נתניה", 32.3215, 34.8532, 30.0, "Asia/Jerusalem", 22),
    ("רחובות", 31.8928, 34.8113, 76.0, "Asia/Jerusalem", 22),
    ("אשקלון", 31.6688, 34.5743, 50.0, "Asia/Jerusalem", 20),
    ("באר שבע", 31.2520, 34.7915, 280.0, "Asia/Jerusalem", 20),
    ("אופקים", 31.3140, 34.6200, 150.0, "Asia/Jerusalem", 20),
    ("נתיבות", 31.4220, 34.5890, 140.0, "Asia/Jerusalem", 20),
    ("קרית גת", 31.6100, 34.7642, 130.0, "Asia/Jerusalem", 22),
    ("לוד", 31.9510, 34.8880, 60.0, "Asia/Jerusalem", 30),
    ("רמלה", 31.9250, 34.8667, 70.0, "Asia/Jerusalem", 30),
    ("רעננה", 32.1840, 34.8710, 50.0, "Asia/Jerusalem", 22),
    ("חדרה", 32.4340, 34.9196, 30.0, "Asia/Jerusalem", 30),
    ("עפולה", 32.6100, 35.2900, 60.0, "Asia/Jerusalem", 30),
    ("עמנואל", 32.1610, 35.1350, 400.0, "Asia/Jerusalem", 30),
    ("טבריה", 32.7959, 35.5310, 0.0, "Asia/Jerusalem", 30),
    ("צפת", 32.9646, 35.4960, 850.0, "Asia/Jerusalem", 30),
    ("ניו יורק", 40.7128, -74.0060, 10.0, "America/New_York", 18),
    ("ברוקלין", 40.6782, -73.9442, 20.0, "America/New_York", 18),
    ("לייקווד", 40.0821, -74.2097, 20.0, "America/New_York", 18),
    ("מונסי", 41.1112, -74.0685, 150.0, "America/New_York", 18),
    ("מיאמי", 25.7617, -80.1918, 2.0, "America/New_York", 18),
    ("שיקגו", 41.8781, -87.6298, 180.0, "America/Chicago", 18),
    ("לוס אנג׳לס", 34.0522, -118.2437, 90.0, "America/Los_Angeles", 18),
    ("טורונטו", 43.6532, -79.3832, 76.0, "America/Toronto", 18),
    ("מונטריאול", 45.5017, -73.5673, 30.0, "America/Toronto", 18),
    ("מקסיקו סיטי", 19.4326, -99.1332, 2240.0, "America/Mexico_City", 18),
    ("בואנוס איירס", -34.6037, -58.3816, 25.0, "America/Argentina/Buenos_Aires", 18),
    ("לונדון", 51.5074, -0.1278, 20.0, "Europe/London", 18),
    ("מנצ׳סטר", 53.4808, -2.2426, 40.0, "Europe/London", 18),
    ("גייטסהד", 54.9527, -1.6034, 30.0, "Europe/London", 18),
    ("פריז", 48.8566, 2.3522, 35.0, "Europe/Paris", 18),
    ("אנטוורפן", 51.2194, 4.4025, 10.0, "Europe/Brussels", 18),
    ("ציריך", 47.3769, 8.5417, 410.0, "Europe/Zurich", 18),
    ("וינה", 48.2082, 16.3738, 190.0, "Europe/Vienna", 18),
    ("מוסקבה", 55.7558, 37.6173, 150.0, "Europe/Moscow", 18),
    ("יוהנסבורג", -26.2041, 28.0473, 1750.0, "Africa/Johannesburg", 18),
    ("מלבורן", -37.8136, 144.9631, 30.0, "Australia/Melbourne", 18),
];

pub fn places() -> Value {
    json!({
        "places": PLACES.iter().map(|p| json!({ "name": p.0, "lat": p.1, "lon": p.2, "elev": p.3, "tz": p.4, "candles": p.5 })).collect::<Vec<_>>(),
        "learn": learn::CYCLES.iter().map(|c| json!({ "id": c.0, "name": c.1 })).collect::<Vec<_>>(),
        "zmanim": times(fixed_from_greg(2026, 1, 1), &Place { lat: 31.78, lon: 35.23, elev: 0.0 }).iter().map(|x| json!({ "id": x.0, "name": x.1 })).collect::<Vec<_>>(),
    })
}
