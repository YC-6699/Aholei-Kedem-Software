//! מידות ושיעורים: the measures of Chazal and today's units (the tool of כלים, `reader/src/72-measures.ts`).
//! The tables are those of Otzaria's measures converter (otzaria.org, published under GPL-3.0): the
//! sizes of Chazal's units against one another, and their sizes today by each opinion.
//! `measures` gives the lists the window shows, `measure` one conversion; the window only draws them.

use anyhow::{anyhow, Result};
use serde::Serialize;

/// A unit of Chazal: its name for many, for one, and its size in the smallest unit of its kind.
type Unit = (&'static str, &'static str, f64);
/// A unit of today and its size in the base unit of its kind (cm, m², cm³, gram, second).
type Modern = (&'static str, f64);
/// An opinion: its name and the size of each unit of Chazal (in the order of the kind's units) in the base unit.
type Opinion = (&'static str, &'static [f64]);

struct Kind {
    name: &'static str,
    units: &'static [Unit],
    modern: &'static [Modern],
    opinions: &'static [Opinion],
}

#[rustfmt::skip] // a table laid out by hand
const KINDS: &[Kind] = &[
    Kind {
        name: "אורך",
        units: &[("אצבעות", "אצבע", 1.0), ("טפחים", "טפח", 4.0), ("זרתות", "זרת", 12.0), ("אמות", "אמה", 24.0), ("קנים", "קנה", 144.0), ("מילים", "מיל", 48000.0), ("פרסאות", "פרסה", 192000.0)],
        modern: &[("מ\"מ", 0.1), ("ס\"מ", 1.0), ("מטר", 100.0), ("ק\"מ", 100000.0)],
        // centimetres
        opinions: &[
            ("רמב\"ם", &[1.9, 7.6, 22.8, 45.6, 273.6, 91200.0, 364800.0]),
            ("רא\"ח נאה", &[2.0, 8.0, 24.0, 48.0, 288.0, 96000.0, 384000.0]),
            ("אגרות משה", &[2.25, 9.0, 27.0, 54.0, 324.0, 108000.0, 432000.0]),
            ("צל\"ח", &[2.34, 9.36, 28.08, 56.16, 337.0, 112300.0, 449300.0]),
            ("חזון איש", &[2.4, 9.6, 28.8, 57.6, 345.6, 115200.0, 460800.0]),
            ("חתם סופר", &[2.7, 10.8, 32.4, 64.8, 388.8, 129600.0, 518400.0]),
        ],
    },
    Kind {
        name: "שטח",
        units: &[("בית רובע", "בית רובע", 1.0), ("בית קב", "בית קב", 4.0), ("בית סאה", "בית סאה", 24.0), ("בית סאתיים", "בית סאתיים", 48.0), ("בית לתך", "בית לתך", 360.0), ("בית כור", "בית כור", 720.0)],
        modern: &[("ס\"מ רבוע", 0.0001), ("מ\"ר", 1.0), ("ק\"מ רבוע", 1e6), ("דונם", 1000.0)],
        // square metres
        opinions: &[
            ("רמב\"ם", &[21.0 + 2.0 / 3.0, 86.0 + 2.0 / 3.0, 520.0, 1040.0, 7800.0, 15600.0]),
            ("רא\"ח נאה", &[24.0, 96.0, 576.0, 1152.0, 8640.0, 17280.0]),
            ("אגרות משה", &[30.375, 121.5, 729.0, 1458.0, 10935.0, 21870.0]),
            ("צל\"ח", &[32.85, 131.4, 788.5, 1577.0, 11827.0, 23655.0]),
            ("חזון איש", &[34.56, 138.25, 829.5, 1659.0, 12442.0, 24883.0]),
            ("חתם סופר", &[43.75, 175.0, 1050.0, 2100.0, 15746.0, 31493.0]),
        ],
    },
    Kind {
        name: "נפח",
        units: &[("רביעיות", "רביעית", 1.0), ("לוגים", "לוג", 4.0), ("קבים", "קב", 16.0), ("עשרונות", "עשרון", 28.8), ("הינים", "הין", 48.0), ("סאים", "סאה", 96.0), ("איפות", "איפה", 288.0), ("לתכים", "לתך", 1440.0), ("כורים", "כור", 2880.0)],
        modern: &[("מ\"מ מעוקב", 0.001), ("ס\"מ מעוקב", 1.0), ("מ\"ל", 1.0), ("ליטר", 1000.0), ("מטר מעוקב", 1e6)],
        // cubic centimetres
        opinions: &[
            ("רמב\"ם", &[76.4, 305.6, 1220.0, 2200.0, 3670.0, 7340.0, 22000.0, 110000.0, 220000.0]),
            ("רא\"ח נאה", &[86.5, 346.0, 1380.0, 2500.0, 4150.0, 8300.0, 24900.0, 124500.0, 249000.0]),
            ("אגרות משה", &[123.0, 492.0, 1970.0, 3500.0, 5900.0, 11800.0, 35400.0, 177000.0, 354000.0]),
            ("צל\"ח", &[139.0, 556.0, 2220.0, 4000.0, 6670.0, 13340.0, 40000.0, 200000.0, 400000.0]),
            ("חזון איש", &[149.3, 597.2, 2400.0, 4300.0, 7200.0, 14300.0, 43000.0, 215000.0, 430000.0]),
            ("חתם סופר", &[212.6, 850.4, 3400.0, 6120.0, 10200.0, 20400.0, 61200.0, 306000.0, 612000.0]),
        ],
    },
    Kind {
        name: "משקל",
        units: &[("דינרים", "דינר", 1.0), ("שקלים", "שקל", 2.0), ("סלעים", "סלע", 4.0), ("טרטימרים", "טרטימר", 50.0), ("מנים", "מנה", 100.0), ("ככרות", "כיכר", 6000.0), ("קנטרים", "קנטר", 10000.0)],
        modern: &[("מ\"ג", 0.001), ("גרם", 1.0), ("ק\"ג", 1000.0), ("טון", 1e6)],
        // grams
        opinions: &[
            ("רש\"י", &[3.54, 7.08, 14.16, 177.0, 354.0, 21240.0, 35400.0]),
            ("ר\"ם מ\"ץ", &[3.84, 7.67, 15.34, 192.0, 384.0, 23040.0, 38400.0]),
            ("ש\"ך", &[3.95, 7.9, 15.8, 197.0, 395.0, 23700.0, 39500.0]),
            ("גאונים ורמב\"ם", &[4.25, 8.5, 17.0, 212.5, 425.0, 25500.0, 42500.0]),
            ("בירורי המידות והשיעורין", &[4.36, 8.72, 17.44, 218.0, 436.0, 26160.0, 43600.0]),
            ("הליכות עולם (לר\"ע יוסף)", &[4.5, 9.0, 18.0, 225.0, 450.0, 27000.0, 45000.0]),
            ("חזון איש ורא\"ח נאה", &[4.8, 9.6, 19.2, 240.0, 480.0, 28800.0, 48000.0]),
        ],
    },
    Kind {
        name: "זמן",
        // the time it takes to walk so many amot
        units: &[
            ("הילוך אמה", "הילוך אמה", 1.0),
            ("הילוך ארבע אמות", "הילוך ארבע אמות", 4.0),
            ("הילוך מאה אמה", "הילוך מאה אמה", 100.0),
            ("הילוך שלושה רבעי מיל", "הילוך שלושה רבעי מיל", 1500.0),
            ("הילוך מיל", "הילוך מיל", 2000.0),
            ("הילוך ארבעה מילים", "הילוך ארבעה מילים", 8000.0),
            ("הילוך פרסה", "הילוך פרסה", 8000.0),
            ("הילוך עשרה פרסאות", "הילוך עשרה פרסאות", 80000.0),
        ],
        modern: &[("שניות", 1.0), ("חלקים", 10.0 / 3.0), ("דקות", 60.0), ("שעות", 3600.0), ("ימים", 86400.0)],
        // seconds
        opinions: &[
            ("שולחן ערוך", &[0.54, 2.16, 54.0, 810.0, 1080.0, 4320.0, 4320.0, 43200.0]),
            ("גר\"א וחתם סופר", &[0.675, 2.7, 67.5, 1012.51, 1350.0, 5400.0, 5400.0, 54000.0]),
            ("רמב\"ם", &[0.72, 2.88, 72.0, 1080.0, 1440.0, 5760.0, 5760.0, 57600.0]),
        ],
    },
];

/// A kind of measure as the window shows it.
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "MeasureKind"))]
pub struct Shown {
    pub name: &'static str,
    /// Chazal's units: the name for many, for one
    pub units: Vec<(&'static str, &'static str)>,
    /// today's units
    pub modern: Vec<&'static str>,
    pub opinions: Vec<&'static str>,
}

/// What the window shows: every kind with its units of Chazal, today's units and the opinions.
pub fn measures() -> Vec<Shown> {
    KINDS.iter().map(|k| Shown { name: k.name, units: k.units.iter().map(|u| (u.0, u.1)).collect(), modern: k.modern.iter().map(|m| m.0).collect(), opinions: k.opinions.iter().map(|o| o.0).collect() }).collect()
}

/// A conversion: one answer (`same`), or one for each opinion (`rows`: the opinion, the size).
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(rename = "Measured"))]
pub struct Measured {
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub same: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub rows: Option<Vec<(&'static str, f64)>>,
}

/// `value` of the unit `from` in the unit `to`. Between two units of Chazal, or two of today, there is one
/// answer (`same`); between Chazal's and today's, one for each opinion not in `off` (`rows`).
pub fn measure(kind: &str, value: f64, from: &str, to: &str, off: &[String]) -> Result<Measured> {
    let k = KINDS.iter().find(|k| k.name == kind).ok_or_else(|| anyhow!("אין סוג מידה כזה"))?;
    let anc = |u: &str| k.units.iter().position(|x| x.0 == u);
    let modern = |u: &str| k.modern.iter().find(|x| x.0 == u).map(|x| x.1);
    let same = |v: f64| Measured { same: Some(v), rows: None };
    let rows = |size: &dyn Fn(&Opinion) -> f64| Measured { same: None, rows: Some(k.opinions.iter().filter(|o| !off.iter().any(|x| x == o.0)).map(|o| (o.0, size(o))).collect()) };
    Ok(match (anc(from), anc(to), modern(from), modern(to)) {
        (Some(a), Some(b), _, _) => same(value * k.units[a].2 / k.units[b].2),
        (_, _, Some(a), Some(b)) => same(value * a / b),
        (Some(a), _, _, Some(b)) => rows(&|o| value * o.1[a] / b),
        (_, Some(b), Some(a), _) => rows(&|o| value * a / o.1[b]),
        _ => return Err(anyhow!("אין יחידה כזאת")),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_opinion_sizes_every_unit() {
        for k in KINDS {
            for o in k.opinions {
                assert_eq!(o.1.len(), k.units.len(), "{} {}", k.name, o.0);
            }
        }
    }

    #[test]
    fn conversions() {
        let near = |v: f64, x: f64| (v - x).abs() < 1e-6;
        assert!(near(measure("אורך", 2.0, "אמות", "טפחים", &[]).unwrap().same.unwrap(), 12.0));
        assert!(near(measure("אורך", 1.0, "מטר", "ס\"מ", &[]).unwrap().same.unwrap(), 100.0));
        let r = measure("אורך", 1.0, "אמות", "ס\"מ", &["רמב\"ם".to_string()]).unwrap().rows.unwrap();
        assert_eq!(r[0].0, "רא\"ח נאה");
        assert!(near(r[0].1, 48.0));
        let r = measure("נפח", 1000.0, "מ\"ל", "רביעיות", &[]).unwrap().rows.unwrap();
        assert!(near(r[1].1, 1000.0 / 86.5));
        let r = measure("זמן", 1.0, "הילוך מיל", "דקות", &[]).unwrap().rows.unwrap();
        assert!(near(r[0].1, 18.0));
        assert!(measure("אורך", 1.0, "אמות", "גרם", &[]).is_err());
    }
}
