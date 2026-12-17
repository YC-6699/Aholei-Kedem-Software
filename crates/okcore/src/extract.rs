//! Text extraction: txt, docx, doc (Word 97-2003), odt, rtf, pdf.

use anyhow::{anyhow, bail, Context, Result};
use std::io::Read;
use std::path::Path;
use std::time::{Duration, Instant};

pub const SUPPORTED: &[&str] = &["txt", "md", "docx", "doc", "odt", "rtf", "pdf"];
/// PDFs larger than this are listed by name only (the whole file would have to be loaded into memory).
pub const MAX_PDF_BYTES: u64 = 200 * 1024 * 1024;
pub const MAX_OTHER_BYTES: u64 = 200 * 1024 * 1024;
const PDF_TIME_BUDGET: Duration = Duration::from_secs(90);
/// The version of the PDF reading: a PDF read by an older one is read again (its book conversion and its place
/// in the library search carry this number), so a book that once came out empty is read with the fixes.
pub const PDF_VER: u32 = 2;
/// The mark a PDF's conversions carry (empty for other files, whose conversions stay as they are).
pub fn pdf_mark(path: &Path) -> String {
    if ext_of(path) == "pdf" {
        format!("|pdf{PDF_VER}")
    } else {
        String::new()
    }
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub enum Status {
    Ok,
    /// a PDF without a text layer (images of pages)
    Scanned,
    TooBig,
    Error(String),
}

pub struct Extracted {
    pub text: String,
    pub status: Status,
    pub pages: u32,
}

pub fn ext_of(path: &Path) -> String {
    path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

pub fn is_supported(path: &Path) -> bool {
    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    if name.starts_with("~$") || name.starts_with('.') || name.starts_with("~WRL") {
        return false;
    }
    SUPPORTED.contains(&ext_of(path).as_str())
}

pub fn extract(path: &Path) -> Extracted {
    let size = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let ext = ext_of(path);
    let limit = if ext == "pdf" { MAX_PDF_BYTES } else { MAX_OTHER_BYTES };
    if size > limit {
        return Extracted { text: String::new(), status: Status::TooBig, pages: 0 };
    }
    // a panic inside a third-party parser must not bring the indexer down
    let p = path.to_path_buf();
    let r = std::panic::catch_unwind(move || -> Result<(String, u32)> {
        match ext.as_str() {
            "txt" | "md" => Ok((strip_markup(&decode_text(&std::fs::read(&p)?)), 0)),
            "docx" => Ok((docx_text(&std::fs::read(&p)?)?, 0)),
            "odt" => Ok((odt_text(&std::fs::read(&p)?)?, 0)),
            "doc" => Ok((doc_text(&std::fs::read(&p)?)?, 0)),
            "rtf" => Ok((rtf_text(&std::fs::read(&p)?), 0)),
            "pdf" => pdf_text(&p),
            _ => bail!("סוג קובץ לא נתמך"),
        }
    });
    match r {
        Ok(Ok((text, pages))) => {
            // page markers do not count as text
            let letters: usize = text.lines().filter(|l| !l.starts_with("\u{0C}[")).map(|l| l.chars().filter(|c| c.is_alphanumeric()).count()).sum();
            let status = if path.extension().map(|e| e.eq_ignore_ascii_case("pdf")).unwrap_or(false) && letters < 30 { Status::Scanned } else { Status::Ok };
            Extracted { text, status, pages }
        }
        Ok(Err(e)) => Extracted { text: String::new(), status: Status::Error(format!("{e:#}")), pages: 0 },
        Err(_) => Extracted { text: String::new(), status: Status::Error("הקובץ פגום או בפורמט לא צפוי".into()), pages: 0 },
    }
}

// ---------------------------------------------------------------- plain text
pub fn decode_text(b: &[u8]) -> String {
    if b.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return String::from_utf8_lossy(&b[3..]).into_owned();
    }
    if b.starts_with(&[0xFF, 0xFE]) {
        return encoding_rs::UTF_16LE.decode(&b[2..]).0.into_owned();
    }
    if b.starts_with(&[0xFE, 0xFF]) {
        return encoding_rs::UTF_16BE.decode(&b[2..]).0.into_owned();
    }
    match std::str::from_utf8(b) {
        Ok(s) => s.to_string(),
        // older Hebrew text files are usually Windows-1255
        Err(_) => encoding_rs::WINDOWS_1255.decode(b).0.into_owned(),
    }
}

/// Text files in the Otzaria format carry simple HTML tags (<h1>, <b>, <big> …): keep the words, drop the tags.
pub fn strip_markup(t: &str) -> String {
    if !(t.contains("</") || t.contains("<br") || t.contains("<h1")) {
        return t.to_string();
    }
    let mut out = String::with_capacity(t.len());
    let mut rest = t;
    while let Some(i) = rest.find('<') {
        out.push_str(&rest[..i]);
        let tail = &rest[i..];
        match tail[1..].find(['>', '<', '\n']) {
            Some(j) if tail.as_bytes()[j + 1] == b'>' && j < 300 => {
                let tag = tail[1..j + 1].trim_start_matches('/').to_ascii_lowercase();
                let name: String = tag.chars().take_while(|c| c.is_ascii_alphanumeric()).collect();
                if name.is_empty() {
                    out.push('<');
                    rest = &tail[1..];
                    continue;
                }
                if matches!(name.as_str(), "br" | "p" | "div" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "li" | "tr") {
                    out.push('\n');
                } else {
                    out.push(' ');
                }
                rest = &tail[j + 2..];
            }
            _ => {
                out.push('<');
                rest = &tail[1..];
            }
        }
    }
    out.push_str(rest);
    out.replace("&nbsp;", " ").replace("&quot;", "\"").replace("&amp;", "&")
}

// ---------------------------------------------------------------- docx / odt (zip + xml)
fn zip_entry(buf: &[u8], name: &str) -> Result<Option<String>> {
    let mut z = zip::ZipArchive::new(std::io::Cursor::new(buf)).context("קובץ Word פגום")?;
    let r = match z.by_name(name) {
        Ok(mut f) => {
            let mut s = String::new();
            f.read_to_string(&mut s)?;
            Some(s)
        }
        Err(_) => None,
    };
    Ok(r)
}

fn xml_text(xml: &str, para: &[&str], text: &str, tab: &[&str], brk: &[&str], space: Option<&str>) -> String {
    use quick_xml::events::Event;
    let mut r = quick_xml::Reader::from_str(xml);
    let mut out = String::new();
    let mut in_text = 0usize;
    loop {
        match r.read_event() {
            Ok(Event::Start(e)) => {
                let n = e.name();
                let n = n.as_ref();
                if n == text {
                    in_text += 1;
                }
            }
            Ok(Event::End(e)) => {
                let n = e.name();
                let n = n.as_ref();
                if n == text {
                    in_text = in_text.saturating_sub(1);
                } else if para.contains(&n) {
                    out.push('\n');
                }
            }
            Ok(Event::Empty(e)) => {
                let n = e.name();
                let n = n.as_ref();
                if tab.contains(&n) {
                    out.push('\t');
                } else if brk.contains(&n) || para.contains(&n) {
                    out.push('\n');
                } else if Some(n) == space {
                    let c = e.try_get_attribute("text:c").ok().flatten().and_then(|a| a.value.parse::<usize>().ok()).unwrap_or(1);
                    out.extend(std::iter::repeat_n(' ', c.min(50)));
                }
            }
            Ok(Event::Text(t)) => {
                if in_text > 0 {
                    let raw: String = t.as_ref().to_string();
                    out.push_str(&unescape_xml(&raw));
                }
            }
            Ok(Event::GeneralRef(e)) => {
                if in_text > 0 {
                    let name: String = e.as_ref().to_string();
                    out.push_str(&unescape_xml(&format!("&{name};")));
                }
            }
            Ok(Event::CData(t)) => {
                if in_text > 0 {
                    out.push_str(t.as_ref());
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    out
}

fn unescape_xml(s: &str) -> String {
    if !s.contains('&') {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find('&') {
        out.push_str(&rest[..i]);
        let tail = &rest[i..];
        if let Some(j) = tail.find(';') {
            let ent = &tail[1..j];
            let rep = match ent {
                "amp" => Some("&".to_string()),
                "lt" => Some("<".into()),
                "gt" => Some(">".into()),
                "quot" => Some("\"".into()),
                "apos" => Some("'".into()),
                _ if ent.starts_with("#x") => u32::from_str_radix(&ent[2..], 16).ok().and_then(char::from_u32).map(|c| c.to_string()),
                _ if ent.starts_with('#') => ent[1..].parse::<u32>().ok().and_then(char::from_u32).map(|c| c.to_string()),
                _ => None,
            };
            match rep {
                Some(r) => {
                    out.push_str(&r);
                    rest = &tail[j + 1..];
                }
                None => {
                    out.push('&');
                    rest = &tail[1..];
                }
            }
        } else {
            out.push_str(tail);
            rest = "";
        }
    }
    out.push_str(rest);
    out
}

pub fn docx_text(buf: &[u8]) -> Result<String> {
    let doc = zip_entry(buf, "word/document.xml")?.ok_or_else(|| anyhow!("לא נמצא תוכן במסמך Word"))?;
    let mut out = xml_text(&doc, &["w:p"], "w:t", &["w:tab"], &["w:br", "w:cr"], None);
    for part in ["word/footnotes.xml", "word/endnotes.xml"] {
        if let Some(x) = zip_entry(buf, part)? {
            let t = xml_text(&x, &["w:p"], "w:t", &["w:tab"], &["w:br", "w:cr"], None);
            if !t.trim().is_empty() {
                out.push_str("\n\n");
                out.push_str(&t);
            }
        }
    }
    Ok(out)
}

pub fn odt_text(buf: &[u8]) -> Result<String> {
    let x = zip_entry(buf, "content.xml")?.ok_or_else(|| anyhow!("לא נמצא תוכן במסמך"))?;
    // in ODT the text sits directly inside text:p / text:h / text:span
    Ok(odt_walk(&x))
}

fn odt_walk(xml: &str) -> String {
    use quick_xml::events::Event;
    let mut r = quick_xml::Reader::from_str(xml);
    let mut out = String::new();
    let mut depth_body = 0usize;
    loop {
        match r.read_event() {
            Ok(Event::Start(e)) => {
                if e.name().as_ref() == "office:body" {
                    depth_body += 1;
                }
            }
            Ok(Event::End(e)) => {
                let n = e.name();
                let n = n.as_ref();
                if n == "office:body" {
                    depth_body = depth_body.saturating_sub(1);
                } else if n == "text:p" || n == "text:h" {
                    out.push('\n');
                }
            }
            Ok(Event::Empty(e)) => {
                let n = e.name();
                match n.as_ref() {
                    "text:tab" => out.push('\t'),
                    "text:line-break" | "text:p" | "text:h" => out.push('\n'),
                    "text:s" => {
                        let c = e.try_get_attribute("text:c").ok().flatten().and_then(|a| a.value.parse::<usize>().ok()).unwrap_or(1);
                        out.extend(std::iter::repeat_n(' ', c.min(50)));
                    }
                    _ => {}
                }
            }
            Ok(Event::Text(t)) => {
                if depth_body > 0 {
                    out.push_str(&unescape_xml(t.as_ref()));
                }
            }
            Ok(Event::GeneralRef(e)) => {
                if depth_body > 0 {
                    out.push_str(&unescape_xml(&format!("&{};", e.as_ref())));
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    out
}

// ---------------------------------------------------------------- doc (Word 97-2003): piece table
pub fn doc_text(buf: &[u8]) -> Result<String> {
    let mut comp = cfb::CompoundFile::open(std::io::Cursor::new(buf)).context("קובץ Word ישן פגום")?;
    let mut wd = Vec::new();
    comp.open_stream("/WordDocument").context("אין זרם WordDocument")?.read_to_end(&mut wd)?;
    if wd.len() < 0x01AA {
        bail!("קובץ Word קצר מדי");
    }
    let flags = u16::from_le_bytes([wd[0x0A], wd[0x0B]]);
    if flags & 0x0100 != 0 {
        bail!("המסמך מוצפן");
    }
    let table_name = if flags & 0x0200 != 0 { "/1Table" } else { "/0Table" };
    let mut table = Vec::new();
    comp.open_stream(table_name).context("אין טבלת מסמך")?.read_to_end(&mut table)?;
    let rd32 = |b: &[u8], o: usize| -> u32 { u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]) };
    let fc_clx = rd32(&wd, 0x01A2) as usize;
    let lcb_clx = rd32(&wd, 0x01A6) as usize;
    if fc_clx + lcb_clx > table.len() || lcb_clx == 0 {
        bail!("מבנה המסמך לא נתמך");
    }
    let clx = &table[fc_clx..fc_clx + lcb_clx];
    let mut i = 0usize;
    while i < clx.len() && clx[i] == 0x01 {
        let cb = u16::from_le_bytes([clx[i + 1], clx[i + 2]]) as usize;
        i += 3 + cb;
    }
    if i >= clx.len() || clx[i] != 0x02 {
        bail!("לא נמצאה טבלת הקטעים");
    }
    let lcb = rd32(clx, i + 1) as usize;
    let plc = &clx[i + 5..(i + 5 + lcb).min(clx.len())];
    let n = (lcb - 4) / 12;
    let mut out = String::new();
    for k in 0..n {
        let cp0 = rd32(plc, k * 4) as usize;
        let cp1 = rd32(plc, (k + 1) * 4) as usize;
        let pcd = (n + 1) * 4 + k * 8;
        let fc_raw = rd32(plc, pcd + 2);
        let compressed = fc_raw & 0x4000_0000 != 0;
        let len = cp1.saturating_sub(cp0);
        if compressed {
            let fc = ((fc_raw & !0x4000_0000) / 2) as usize;
            let end = (fc + len).min(wd.len());
            if fc < end {
                out.push_str(&encoding_rs::WINDOWS_1252.decode(&wd[fc..end]).0);
            }
        } else {
            let fc = fc_raw as usize;
            let end = (fc + len * 2).min(wd.len());
            if fc < end {
                out.push_str(&encoding_rs::UTF_16LE.decode(&wd[fc..end]).0);
            }
        }
    }
    Ok(clean_word_chars(&out))
}

/// Word control characters: keep field results, drop field codes, turn marks into line breaks.
fn clean_word_chars(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut field: Vec<bool> = Vec::new(); // true while inside a field's code part
    for c in s.chars() {
        match c {
            '\u{13}' => field.push(true),
            '\u{14}' => {
                if let Some(l) = field.last_mut() {
                    *l = false;
                }
            }
            '\u{15}' => {
                field.pop();
            }
            _ if field.last().copied().unwrap_or(false) => {}
            '\r' | '\u{0B}' | '\u{0C}' | '\u{0E}' => out.push('\n'),
            '\u{07}' => out.push('\t'),
            '\u{01}' | '\u{08}' | '\u{02}' | '\u{05}' => {}
            c if (c as u32) < 0x20 && c != '\t' && c != '\n' => {}
            c => out.push(c),
        }
    }
    out
}

// ---------------------------------------------------------------- rtf
pub fn rtf_text(b: &[u8]) -> String {
    let s = String::from_utf8_lossy(b);
    let bytes = s.as_bytes();
    let mut out = String::new();
    let mut i = 0usize;
    // stack of (skip, uc) per group
    let mut stack: Vec<(bool, usize)> = vec![(false, 1)];
    let mut codepage = encoding_rs::WINDOWS_1252;
    let fonts = rtf_font_charsets(&s);
    // the code page of the font in use wins over the document default (Hebrew fonts: \fcharset177)
    let mut font_cp: Vec<Option<&'static encoding_rs::Encoding>> = vec![None];
    let mut pending: Vec<u8> = Vec::new();
    let mut skip_chars = 0usize;
    let flush = |pending: &mut Vec<u8>, out: &mut String, cp: &'static encoding_rs::Encoding| {
        if !pending.is_empty() {
            out.push_str(&cp.decode(pending).0);
            pending.clear();
        }
    };
    while i < bytes.len() {
        let c = bytes[i];
        let skip = stack.last().map(|s| s.0).unwrap_or(false);
        match c {
            b'{' => {
                flush(&mut pending, &mut out, font_cp.last().copied().flatten().unwrap_or(codepage));
                let top = *stack.last().unwrap_or(&(false, 1));
                stack.push(top);
                let f = *font_cp.last().unwrap_or(&None);
                font_cp.push(f);
                i += 1;
            }
            b'}' => {
                flush(&mut pending, &mut out, font_cp.last().copied().flatten().unwrap_or(codepage));
                stack.pop();
                font_cp.pop();
                if stack.is_empty() {
                    stack.push((false, 1));
                }
                if font_cp.is_empty() {
                    font_cp.push(None);
                }
                i += 1;
            }
            b'\\' => {
                i += 1;
                if i >= bytes.len() {
                    break;
                }
                let n = bytes[i];
                if n == b'\'' && i + 2 < bytes.len() {
                    if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                        if skip_chars > 0 {
                            skip_chars -= 1;
                        } else if !skip {
                            pending.push(v);
                        }
                    }
                    i += 3;
                    continue;
                }
                if !n.is_ascii_alphabetic() {
                    flush(&mut pending, &mut out, font_cp.last().copied().flatten().unwrap_or(codepage));
                    if !skip {
                        match n {
                            b'\\' | b'{' | b'}' => out.push(n as char),
                            b'~' => out.push('\u{a0}'),
                            b'-' | b'_' => {}
                            b'*' => {
                                if let Some(t) = stack.last_mut() {
                                    t.0 = true;
                                }
                            }
                            b'\n' | b'\r' => out.push('\n'),
                            _ => {}
                        }
                    } else if n == b'*' {
                        if let Some(t) = stack.last_mut() {
                            t.0 = true;
                        }
                    }
                    i += 1;
                    continue;
                }
                let ws = i;
                while i < bytes.len() && bytes[i].is_ascii_alphabetic() {
                    i += 1;
                }
                let word = &s[ws..i];
                let ns = i;
                if i < bytes.len() && (bytes[i] == b'-' || bytes[i].is_ascii_digit()) {
                    i += 1;
                    while i < bytes.len() && bytes[i].is_ascii_digit() {
                        i += 1;
                    }
                }
                let param: Option<i64> = s[ns..i].parse().ok();
                if i < bytes.len() && bytes[i] == b' ' {
                    i += 1;
                }
                flush(&mut pending, &mut out, font_cp.last().copied().flatten().unwrap_or(codepage));
                match word {
                    "f" if !skip => {
                        if let (Some(p), Some(slot)) = (param, font_cp.last_mut()) {
                            *slot = fonts.get(&p).copied();
                        }
                    }
                    "fonttbl" | "colortbl" | "stylesheet" | "info" | "pict" | "object" | "header" | "footer" | "headerl" | "headerr" | "footerl" | "footerr" | "themedata" | "colorschememapping" | "latentstyles" | "datastore"
                    | "xmlnstbl" | "listtable" | "listoverridetable" | "rsidtbl" | "generator" => {
                        if let Some(t) = stack.last_mut() {
                            t.0 = true;
                        }
                    }
                    "ansicpg" => {
                        if let Some(p) = param {
                            codepage = match p {
                                1255 => encoding_rs::WINDOWS_1255,
                                1256 => encoding_rs::WINDOWS_1256,
                                1251 => encoding_rs::WINDOWS_1251,
                                65001 => encoding_rs::UTF_8,
                                _ => encoding_rs::WINDOWS_1252,
                            }
                        }
                    }
                    "uc" => {
                        if let (Some(t), Some(p)) = (stack.last_mut(), param) {
                            t.1 = p.max(0) as usize;
                        }
                    }
                    "u" => {
                        if let Some(p) = param {
                            let cp = if p < 0 { (p + 65536) as u32 } else { p as u32 };
                            if !skip {
                                if let Some(ch) = char::from_u32(cp) {
                                    out.push(ch);
                                }
                            }
                            skip_chars = stack.last().map(|t| t.1).unwrap_or(1);
                        }
                    }
                    "par" | "line" | "sect" | "page" | "row" => {
                        if !skip {
                            out.push('\n')
                        }
                    }
                    "tab" | "cell" if !skip => out.push('\t'),
                    _ => {}
                }
            }
            b'\r' | b'\n' => i += 1,
            _ => {
                if skip_chars > 0 {
                    skip_chars -= 1;
                } else if !skip {
                    pending.push(c);
                }
                i += 1;
            }
        }
    }
    flush(&mut pending, &mut out, font_cp.last().copied().flatten().unwrap_or(codepage));
    out
}

/// font number → code page, from the RTF font table
fn rtf_font_charsets(s: &str) -> std::collections::HashMap<i64, &'static encoding_rs::Encoding> {
    let mut m = std::collections::HashMap::new();
    let Some(ft) = s.find("\\fonttbl") else { return m };
    let body = &s[ft..s.len().min(ft + 200_000)];
    let mut depth = 0i32;
    let mut end = body.len();
    for (i, c) in body.char_indices() {
        if c == '{' {
            depth += 1;
        } else if c == '}' {
            depth -= 1;
            if depth < 0 {
                end = i;
                break;
            }
        }
    }
    let body = &body[..end];
    // control words in order: \fN starts a font entry, \fcharsetN gives its code page
    let bb = body.as_bytes();
    let mut cur: Option<i64> = None;
    let mut i = 0usize;
    while i < bb.len() {
        if bb[i] == b'\\' {
            let ws = i + 1;
            let mut j = ws;
            while j < bb.len() && bb[j].is_ascii_alphabetic() {
                j += 1;
            }
            let word = &body[ws..j];
            let ds = j;
            while j < bb.len() && bb[j].is_ascii_digit() {
                j += 1;
            }
            let num: Option<i64> = body[ds..j].parse().ok();
            match (word, num) {
                ("f", Some(n)) => cur = Some(n),
                ("fcharset", Some(cs)) => {
                    let enc = match cs {
                        177 => Some(encoding_rs::WINDOWS_1255),
                        178 | 180 => Some(encoding_rs::WINDOWS_1256),
                        204 => Some(encoding_rs::WINDOWS_1251),
                        161 => Some(encoding_rs::WINDOWS_1253),
                        _ => None,
                    };
                    if let (Some(f), Some(e)) = (cur, enc) {
                        m.insert(f, e);
                    }
                }
                _ => {}
            }
            i = j.max(i + 1);
        } else {
            i += 1;
        }
    }
    m
}

// ---------------------------------------------------------------- pdf
/// Collects glyphs with their positions, then rebuilds lines in reading order:
/// glyphs are grouped by baseline and ordered right-to-left on Hebrew lines, so the text comes out
/// in logical order whether the PDF stores it visually or logically.
struct Collector {
    pages: Vec<String>,
    glyphs: Vec<(f64, f64, f64, f64, String)>, // x, y, font size, advance width, text
    deadline: Instant,
}

impl pdf_extract::OutputDev for Collector {
    fn begin_page(&mut self, _n: u32, _mb: &pdf_extract::MediaBox, _ab: Option<(f64, f64, f64, f64)>) -> Result<(), pdf_extract::OutputError> {
        self.glyphs.clear();
        Ok(())
    }
    fn end_page(&mut self) -> Result<(), pdf_extract::OutputError> {
        let t = layout(&mut self.glyphs);
        self.pages.push(t);
        Ok(())
    }
    fn output_character(&mut self, trm: &pdf_extract::Transform, width: f64, _spacing: f64, font_size: f64, ch: &str) -> Result<(), pdf_extract::OutputError> {
        if self.glyphs.len().is_multiple_of(4096) && Instant::now() > self.deadline {
            return Err(pdf_extract::OutputError::FormatError(std::fmt::Error));
        }
        let scale = (trm.m11 * trm.m11 + trm.m12 * trm.m12).sqrt().max(1e-6);
        let sz = (font_size * (trm.m21 * trm.m21 + trm.m22 * trm.m22).sqrt()).abs().max(1.0);
        let w = (width * font_size * scale).abs();
        // some fonts map the space glyph to a control character
        let t: String = ch.chars().map(|c| if (c as u32) < 0x20 || c == '\u{FFFD}' { ' ' } else { c }).collect();
        self.glyphs.push((trm.m31, trm.m32, sz, w, t));
        Ok(())
    }
    fn begin_word(&mut self) -> Result<(), pdf_extract::OutputError> {
        Ok(())
    }
    fn end_word(&mut self) -> Result<(), pdf_extract::OutputError> {
        Ok(())
    }
    fn end_line(&mut self) -> Result<(), pdf_extract::OutputError> {
        Ok(())
    }
}

fn is_rtl_char(s: &str) -> bool {
    s.chars().any(|c| ('\u{0590}'..='\u{05FF}').contains(&c) || ('\u{0600}'..='\u{06FF}').contains(&c) || ('\u{FB1D}'..='\u{FB4F}').contains(&c))
}

fn layout(g: &mut [(f64, f64, f64, f64, String)]) -> String {
    if g.is_empty() {
        return String::new();
    }
    // lines: cluster by y (top to bottom)
    let mut idx: Vec<usize> = (0..g.len()).collect();
    idx.sort_by(|&a, &b| g[b].1.partial_cmp(&g[a].1).unwrap_or(std::cmp::Ordering::Equal));
    let mut lines: Vec<Vec<usize>> = Vec::new();
    let mut cur_y = f64::NAN;
    for i in idx {
        let (_, y, sz, _, _) = &g[i];
        if lines.is_empty() || (cur_y - y).abs() > (sz * 0.45).max(1.5) {
            lines.push(vec![i]);
            cur_y = *y;
        } else {
            lines.last_mut().unwrap().push(i);
        }
    }
    let mut out = String::new();
    for line in lines {
        let rtl = line.iter().filter(|&&i| is_rtl_char(&g[i].4)).count() * 2 >= line.iter().filter(|&&i| g[i].4.chars().any(|c| c.is_alphabetic())).count().max(1);
        let mut l = line.clone();
        if rtl {
            l.sort_by(|&a, &b| g[b].0.partial_cmp(&g[a].0).unwrap_or(std::cmp::Ordering::Equal));
        } else {
            l.sort_by(|&a, &b| g[a].0.partial_cmp(&g[b].0).unwrap_or(std::cmp::Ordering::Equal));
        }
        if rtl {
            // numbers and Latin words inside a Hebrew line read left to right: put each such run back in order
            let is_ltr = |t: &str| t.chars().any(|c| c.is_ascii_alphanumeric() || (c.is_alphabetic() && !is_rtl_char(&c.to_string())));
            let is_join = |t: &str| t.chars().all(|c| matches!(c, '.' | ',' | ':' | '/' | '-' | '%'));
            let mut k = 0;
            while k < l.len() {
                if is_ltr(&g[l[k]].4) {
                    let mut e = k + 1;
                    while e < l.len() && (is_ltr(&g[l[e]].4) || (is_join(&g[l[e]].4) && e + 1 < l.len() && is_ltr(&g[l[e + 1]].4))) {
                        e += 1;
                    }
                    l[k..e].reverse();
                    k = e;
                } else {
                    k += 1;
                }
            }
        }
        let mut prev: Option<(f64, f64, f64)> = None; // x, width, size
        let mut s = String::new();
        for i in l {
            let (x, _, sz, w, t) = &g[i];
            if let Some((px, pw, psz)) = prev {
                // the empty room between the end of one glyph and the start of the next
                let gap = if rtl { px - (x + w) } else { x - (px + pw) };
                if gap > psz.max(*sz) * 0.12 && !s.ends_with(' ') && !t.starts_with(' ') {
                    s.push(' ');
                }
            }
            s.push_str(t);
            prev = Some((*x, *w, *sz));
        }
        let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
        if !s.is_empty() {
            out.push_str(&s);
            out.push('\n');
        }
    }
    out
}

/// The text of a PDF for the files search: at most [`PDF_TIME_BUDGET`] for one file.
pub fn pdf_text(path: &Path) -> Result<(String, u32)> {
    pdf_text_within(path, Some(PDF_TIME_BUDGET))
}

/// The whole text of a PDF, however long it takes (a book: converted once, then kept).
pub fn pdf_text_full(path: &Path) -> Result<(String, u32)> {
    pdf_text_within(path, None)
}

/// References to objects the file does not hold (a font, a descriptor… lost when the file was written or
/// that the parser could not read). Other readers skip them; the text library stops at the first one, so they
/// are taken out first: a dictionary entry is removed (as if the key were not there), an array item becomes null.
fn drop_dangling(doc: &mut pdf_extract::Document) -> usize {
    use pdf_extract::Object;
    let have: std::collections::HashSet<pdf_extract::ObjectId> = doc.objects.keys().copied().collect();
    fn fix(o: &mut Object, have: &std::collections::HashSet<pdf_extract::ObjectId>, n: &mut usize) {
        match o {
            Object::Array(a) => {
                for x in a.iter_mut() {
                    if matches!(x, Object::Reference(r) if !have.contains(r)) {
                        *x = Object::Null;
                        *n += 1;
                    } else {
                        fix(x, have, n);
                    }
                }
            }
            Object::Dictionary(d) => fix_dict(d, have, n),
            Object::Stream(st) => fix_dict(&mut st.dict, have, n),
            _ => {}
        }
    }
    fn fix_dict(d: &mut pdf_extract::Dictionary, have: &std::collections::HashSet<pdf_extract::ObjectId>, n: &mut usize) {
        let gone: Vec<Vec<u8>> = d.iter().filter(|(_, v)| matches!(v, Object::Reference(r) if !have.contains(r))).map(|(k, _)| k.clone()).collect();
        for k in gone {
            d.remove(&k);
            *n += 1;
        }
        for (_, v) in d.iter_mut() {
            fix(v, have, n);
        }
    }
    let mut n = 0;
    for o in doc.objects.values_mut() {
        fix(o, &have, &mut n);
    }
    n
}

/// How many of the objects the cross-reference table lists could not be read (its offsets are wrong).
fn unread_objects(doc: &pdf_extract::Document) -> usize {
    let have: std::collections::HashSet<u32> = doc.objects.keys().map(|k| k.0).collect();
    doc.reference_table.entries.iter().filter(|(id, e)| matches!(e, pdf_extract::xref::XrefEntry::Normal { .. }) && !have.contains(*id)).count()
}

/// A copy of the file with a cross-reference table made again from the objects themselves, as other readers do
/// when the file's own table is broken: every "N G obj" at the start of a line is found (the last one wins, as
/// in an updated file), and the catalog is taken from the last trailer or cross-reference stream that names it,
/// or else from the object that is the catalog. Objects inside object streams come with their stream.
fn rebuild_xref(bytes: &[u8]) -> Option<Vec<u8>> {
    let start = bytes.windows(5).position(|w| w == b"%PDF-")?;
    let body = &bytes[start..];
    let obj_re = regex::bytes::Regex::new(r"(?m)(?:^|[\r\n])[ \t]*(\d{1,10})[ \t\r\n]+(\d{1,5})[ \t\r\n]+obj\b").ok()?;
    let mut offs: std::collections::BTreeMap<u32, (u16, usize)> = std::collections::BTreeMap::new();
    for c in obj_re.captures_iter(body) {
        let m = c.get(1)?;
        let (Some(n), Some(g)) = (std::str::from_utf8(m.as_bytes()).ok().and_then(|x| x.parse::<u32>().ok()), std::str::from_utf8(&c[2]).ok().and_then(|x| x.parse::<u16>().ok())) else { continue };
        if n == 0 {
            continue;
        }
        offs.insert(n, (g, m.start()));
    }
    if offs.is_empty() {
        return None;
    }
    let root_re = regex::bytes::Regex::new(r"/Root[ \t\r\n]*(\d+)[ \t\r\n]+(\d+)[ \t\r\n]+R").ok()?;
    let root = match root_re.captures_iter(body).last() {
        Some(c) => format!("{} {} R", String::from_utf8_lossy(&c[1]), String::from_utf8_lossy(&c[2])),
        None => {
            // the catalog object itself
            let cat_re = regex::bytes::Regex::new(r"/Type[ \t\r\n]*/Catalog\b").ok()?;
            let at = cat_re.find(body)?.start();
            let (n, (g, _)) = offs.iter().filter(|(_, (_, o))| *o < at).max_by_key(|(_, (_, o))| *o)?;
            format!("{n} {g} R")
        }
    };
    let info_re = regex::bytes::Regex::new(r"/Info[ \t\r\n]*(\d+)[ \t\r\n]+(\d+)[ \t\r\n]+R").ok()?;
    let info = info_re.captures_iter(body).last().map(|c| format!(" /Info {} {} R", String::from_utf8_lossy(&c[1]), String::from_utf8_lossy(&c[2]))).unwrap_or_default();
    let max = *offs.keys().last()?;
    let mut out = body.to_vec();
    out.extend_from_slice(b"\n");
    let xref_at = out.len();
    let mut x = format!("xref\n0 {}\n0000000000 65535 f\r\n", max + 1);
    for n in 1..=max {
        match offs.get(&n) {
            Some((g, o)) => x.push_str(&format!("{o:010} {g:05} n\r\n")),
            None => x.push_str("0000000000 00000 f\r\n"),
        }
    }
    x.push_str(&format!("trailer\n<< /Size {} /Root {root}{info} >>\nstartxref\n{xref_at}\n%%EOF\n", max + 1));
    out.extend_from_slice(x.as_bytes());
    Some(out)
}

/// Opens a PDF for its text; when its cross-reference table is broken (objects missing, or the file does not
/// open), the table is made again and the better of the two is used.
fn pdf_open(path: &Path) -> Result<pdf_extract::Document> {
    let bytes = std::fs::read(path)?;
    let first = pdf_extract::Document::load_mem(&bytes);
    let bad = match &first {
        Ok(d) => !d.is_encrypted() && unread_objects(d) > 0,
        Err(_) => true,
    };
    if !bad {
        return first.map_err(|e| anyhow!("PDF לא תקין: {e}"));
    }
    let second = rebuild_xref(&bytes).and_then(|b| pdf_extract::Document::load_mem(&b).ok());
    match (first, second) {
        (Ok(a), Some(b)) => Ok(if b.objects.len() > a.objects.len() { b } else { a }),
        (Ok(a), None) => Ok(a),
        (Err(_), Some(b)) => Ok(b),
        (Err(e), None) => Err(anyhow!("PDF לא תקין: {e}")),
    }
}

fn pdf_text_within(path: &Path, budget: Option<Duration>) -> Result<(String, u32)> {
    let mut doc = pdf_open(path)?;
    if doc.is_encrypted() {
        bail!("ה־PDF מוגן בסיסמה");
    }
    drop_dangling(&mut doc);
    let pages: Vec<u32> = doc.get_pages().keys().copied().collect();
    let n = pages.len() as u32;
    // far in the future = no limit
    let deadline = Instant::now() + budget.unwrap_or(Duration::from_secs(60 * 60 * 24 * 365));
    let mut col = Collector { pages: Vec::new(), glyphs: Vec::new(), deadline };
    // one page: a page the library cannot finish (a panic, an error) keeps the text it gave before it stopped
    let page = |col: &mut Collector, p: u32| -> String {
        let before = col.pages.len();
        col.glyphs.clear();
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| pdf_extract::output_doc_page(&doc, col, p)));
        if col.pages.len() > before {
            return col.pages.pop().unwrap_or_default();
        }
        let _ = r;
        layout(&mut col.glyphs)
    };
    // a scan: none of the first pages has text, and neither has any of a few pages spread over the book
    // (a printed book may begin with scanned pages: its title page, approbations…)
    let mut out_pages: Vec<String> = Vec::with_capacity(pages.len());
    let mut checked_spread = false;
    for (k, p) in pages.iter().enumerate() {
        if Instant::now() > col.deadline {
            break;
        }
        let t = page(&mut col, *p);
        out_pages.push(t);
        if !checked_spread && k == 7 && out_pages.iter().all(|t| t.trim().is_empty()) {
            checked_spread = true;
            let probes: Vec<usize> = (1..=10).map(|i| i * pages.len() / 11).filter(|&i| i > 7).collect();
            let any = probes.iter().any(|&i| !page(&mut col, pages[i]).trim().is_empty());
            if !any {
                break;
            }
        }
    }
    let mut out = String::new();
    for (i, t) in out_pages.iter().enumerate() {
        out.push_str(&format!("\u{0C}[עמוד {}]\n", i + 1));
        out.push_str(t);
    }
    Ok((out, n))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rtf_hebrew() {
        let r = b"{\\rtf1\\ansi\\ansicpg1255{\\fonttbl{\\f0 David;}}\\f0 \\'f9\\'ec\\'e5\\'ed \\par \\u1488?\\u1489? end}";
        let t = rtf_text(r);
        assert!(t.contains("שלום"), "{t}");
        assert!(t.contains("אב"), "{t}");
        assert!(!t.contains("David"));
    }
    #[test]
    fn word_fields() {
        let s = "abc\u{13} HYPERLINK x \u{14}link\u{15}def\r";
        assert_eq!(clean_word_chars(s), "abclinkdef\n");
    }
    /// a PDF of plain Helvetica pages; `font_extra` is added to the font's dictionary (e.g. a reference to an
    /// object the file does not hold), and a page with `None` has no text (like a scanned page)
    fn test_pdf(pages: &[Option<&str>], font_extra: &str) -> Vec<u8> {
        let mut objs: Vec<String> = vec![
            "<< /Type /Catalog /Pages 2 0 R >>".into(),
            format!("<< /Type /Pages /Kids [{}] /Count {} >>", (0..pages.len()).map(|i| format!("{} 0 R", 4 + i * 2)).collect::<Vec<_>>().join(" "), pages.len()),
            format!("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding {font_extra} >>"),
        ];
        for (i, t) in pages.iter().enumerate() {
            let c = match t {
                Some(t) => format!("BT /F1 20 Tf 40 300 Td ({t}) Tj ET"),
                None => "0 0 1 rg 20 20 50 50 re f".into(),
            };
            objs.push(format!("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 400] /Resources << /Font << /F1 3 0 R >> >> /Contents {} 0 R >>", 5 + i * 2));
            objs.push(format!("<< /Length {} >>\nstream\n{c}\nendstream", c.len()));
        }
        let mut pdf = String::from("%PDF-1.4\n");
        let mut offs = vec![];
        for (i, o) in objs.iter().enumerate() {
            offs.push(pdf.len());
            pdf += &format!("{} 0 obj\n{o}\nendobj\n", i + 1);
        }
        let xref = pdf.len();
        pdf += &format!("xref\n0 {}\n0000000000 65535 f \n", objs.len() + 1);
        for o in offs {
            pdf += &format!("{o:010} 00000 n \n");
        }
        pdf += &format!("trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n", objs.len() + 1);
        pdf.into_bytes()
    }

    #[test]
    fn a_pdf_whose_font_points_at_a_missing_object_is_still_read() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("a.pdf");
        let words = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India", "Juliet"];
        // the font's widths and descriptor are objects that are not in the file (as in the books that failed)
        std::fs::write(&p, test_pdf(&words.iter().map(|w| Some(*w)).collect::<Vec<_>>(), "/FirstChar 32 /LastChar 255 /Widths 90 0 R /FontDescriptor 91 0 R /ToUnicode 92 0 R")).unwrap();
        let (t, n) = pdf_text_full(&p).unwrap();
        assert_eq!(n, 10);
        for w in words {
            assert!(t.contains(w), "{w} missing in {t}");
        }
    }

    #[test]
    fn a_pdf_whose_cross_reference_table_is_broken_is_read() {
        let dir = tempfile::tempdir().unwrap();
        let words = ["Papa", "Quebec", "Romeo", "Sierra"];
        let good = test_pdf(&words.iter().map(|w| Some(*w)).collect::<Vec<_>>(), "");
        let s = String::from_utf8(good.clone()).unwrap();
        // every offset in the table points 7 bytes too far (as in a file edited by a program that did not fix it)
        let x = s.find("xref\n").unwrap();
        let (head, table) = s.split_at(x);
        let table: String = table
            .lines()
            .map(|l| match l.split(' ').collect::<Vec<_>>()[..] {
                [o, g, "n"] if o.len() == 10 => format!("{:010} {g} n ", o.parse::<usize>().unwrap() + 7),
                _ => l.to_string(),
            })
            .collect::<Vec<_>>()
            .join("\n");
        let p = dir.path().join("x.pdf");
        std::fs::write(&p, format!("{head}{table}\n")).unwrap();
        let (t, n) = pdf_text_full(&p).unwrap();
        assert_eq!(n, 4);
        for w in words {
            assert!(t.contains(w), "{w} missing in {t}");
        }
        // no table at all, and startxref pointing nowhere
        let p2 = dir.path().join("y.pdf");
        std::fs::write(&p2, format!("{head}startxref\n999999\n%%EOF\n")).unwrap();
        let (t, _) = pdf_text_full(&p2).unwrap();
        assert!(t.contains("Sierra"), "{t}");
        // a key twice in one dictionary
        let p3 = dir.path().join("z.pdf");
        std::fs::write(&p3, test_pdf(&[Some("Tango")], "/BaselineShift 0 /BaselineShift 1")).unwrap();
        assert!(pdf_text_full(&p3).unwrap().0.contains("Tango"));
    }

    #[test]
    fn a_book_that_begins_with_scanned_pages_is_read_to_its_end() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("b.pdf");
        // a title page and approbations as pictures, then the printed text
        let mut pages: Vec<Option<&str>> = vec![None; 12];
        pages.extend(["Kilo", "Lima", "Mike", "November"].iter().map(|w| Some(*w)));
        std::fs::write(&p, test_pdf(&pages, "")).unwrap();
        let (t, n) = pdf_text_full(&p).unwrap();
        assert_eq!(n, 16);
        assert!(t.contains("Kilo") && t.contains("November"), "{t}");
        assert_eq!(t.matches("[עמוד ").count(), 16);
        // a real scan: no page has text, and the reading stops early
        let q = dir.path().join("c.pdf");
        std::fs::write(&q, test_pdf(&vec![None; 40], "")).unwrap();
        let (t, _) = pdf_text_full(&q).unwrap();
        assert!(t.matches("[עמוד ").count() < 40 && t.replace(|c: char| c != ' ' && !c.is_alphabetic(), "").trim().chars().filter(|c| c.is_ascii_alphabetic()).count() == 0);
    }

    #[test]
    fn text_1255() {
        let b = encoding_rs::WINDOWS_1255.encode("שלום עולם").0.into_owned();
        assert_eq!(decode_text(&b), "שלום עולם");
    }
}
