//! A book pack built from a folder of the user's own files (a private library that never leaves his
//! computer): every book is converted to the reader's text exactly as the program converts a file it opens
//! (`booktext`), and a PDF is also kept as it is inside the pack (`okpack::Writer::add_file`), so the reader
//! shows its pages while the search, the commentaries and the copy work on its text.
//!
//! Which files, their titles and places come from a list (`map.tsv`), one book a line, tab separated:
//!
//! ```text
//! # path in the folder   title           category (from the top, / between levels)   order   [work id]   [authors, comma separated]
//! קבצים/רמבם.pdf          רמב"ם מוגה       הלכה/רמב"ם                                   3
//! ```
//!
//! An empty title is the file's name; an empty work id is `<pack id>:<path>`, so the same file keeps its
//! notes and its place in an update as long as its path stays. Without a list (`-`) every file of the folder
//! that the program can read becomes a book, in the folder's own tree.

use crate::booktext::{self, Src};
use crate::extract;
use crate::okpack::{BookIn, PackMeta, Writer};
use anyhow::{anyhow, bail, Context, Result};
use std::path::{Path, PathBuf};

/// One line of the list.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct FolderBook {
    /// the file, relative to the folder (with `/`)
    pub rel: String,
    pub title: String,
    pub category: Vec<String>,
    pub ord: i64,
    pub work: String,
    pub authors: Vec<String>,
}

/// The kinds of files the program can read as books.
pub const KINDS: [&str; 8] = ["txt", "md", "docx", "doc", "odt", "rtf", "pdf", "json"];

fn norm_rel(s: &str) -> String {
    s.trim().replace('\\', "/").trim_matches('/').to_string()
}

fn split_cat(s: &str) -> Vec<String> {
    s.split(['/', '\\']).map(str::trim).filter(|x| !x.is_empty()).map(str::to_string).collect()
}

/// The list (`map.tsv`): blank lines and lines beginning with `#` are skipped.
pub fn read_map(text: &str) -> Result<Vec<FolderBook>> {
    let mut out = vec![];
    for (i, line) in text.trim_start_matches('\u{FEFF}').lines().enumerate() {
        if line.trim().is_empty() || line.trim_start().starts_with('#') {
            continue;
        }
        let c: Vec<&str> = line.split('\t').collect();
        let rel = norm_rel(c[0]);
        if rel.is_empty() {
            bail!("line {}: no file", i + 1);
        }
        let ord = match c.get(3).map(|s| s.trim()).filter(|s| !s.is_empty()) {
            Some(s) => s.parse().map_err(|_| anyhow!("line {}: the order is not a number: {s}", i + 1))?,
            None => out.len() as i64,
        };
        out.push(FolderBook {
            rel,
            title: c.get(1).map(|s| s.trim().to_string()).unwrap_or_default(),
            category: c.get(2).map(|s| split_cat(s)).unwrap_or_default(),
            ord,
            work: c.get(4).map(|s| s.trim().to_string()).unwrap_or_default(),
            authors: c.get(5).map(|s| s.split(',').map(str::trim).filter(|a| !a.is_empty()).map(str::to_string).collect()).unwrap_or_default(),
        });
    }
    Ok(out)
}

/// Every readable file of the folder, in its own tree (by name), for building without a list.
pub fn walk(dir: &Path) -> Result<Vec<FolderBook>> {
    fn go(dir: &Path, rel: &[String], out: &mut Vec<FolderBook>) -> Result<()> {
        let mut ents: Vec<_> = std::fs::read_dir(dir).with_context(|| format!("cannot read {}", dir.display()))?.filter_map(|e| e.ok()).collect();
        ents.sort_by_key(|e| e.file_name());
        for e in ents {
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || name.starts_with("~$") {
                continue;
            }
            let p = e.path();
            if p.is_dir() {
                let mut r = rel.to_vec();
                r.push(name);
                go(&p, &r, out)?;
            } else if KINDS.contains(&extract::ext_of(&p).as_str()) {
                let mut parts = rel.to_vec();
                parts.push(name);
                out.push(FolderBook { rel: parts.join("/"), category: rel.to_vec(), ord: out.len() as i64, ..Default::default() });
            }
        }
        Ok(())
    }
    let mut out = vec![];
    go(dir, &[], &mut out)?;
    Ok(out)
}

/// What a build did: the books written, and those left out with the reason.
#[derive(Debug, Default)]
pub struct Report {
    pub books: usize,
    pub files: usize,
    pub left_out: Vec<(String, String)>,
    /// books whose text could not be read; a PDF among them is still shown as it is
    pub no_text: Vec<(String, String)>,
}

/// Builds `out` from the files of `dir` listed in `books`. `cache` keeps the converted texts between builds
/// (a long PDF is read once, not at every build).
pub fn build(dir: &Path, books: &[FolderBook], out: &Path, meta: PackMeta, cache: &Path, source: &str, license: &str) -> Result<Report> {
    let mut rep = Report::default();
    let prefix = meta.id.clone();
    let mut w = Writer::create(out, meta)?;
    w.no_vacuum();
    let mut files: Vec<(String, PathBuf)> = vec![];
    let mut seen = std::collections::HashSet::new();
    for b in books {
        let path = b.rel.split('/').fold(dir.to_path_buf(), |p, s| p.join(s));
        let stem = path.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        let title = if b.title.is_empty() { stem } else { b.title.clone() };
        let work = if b.work.is_empty() { format!("{prefix}:{}", b.rel) } else { b.work.clone() };
        if !path.is_file() {
            rep.left_out.push((b.rel.clone(), "the file is not there".into()));
            continue;
        }
        if !seen.insert(work.clone()) {
            rep.left_out.push((b.rel.clone(), format!("the work id {work} is used twice")));
            continue;
        }
        let pdf = extract::ext_of(&path) == "pdf";
        let text = match booktext::get(cache, &Src::File { path: path.to_string_lossy().to_string(), name: title.clone() }) {
            Ok(t) => t.text,
            Err(e) if pdf => {
                // the pages are still shown; only the text (search, copy) is missing
                rep.no_text.push((b.rel.clone(), format!("{e:#}")));
                format!("<h1>{}</h1>\n<h2>עמוד א</h2>\nלא ניתן היה לקרוא את הטקסט של הקובץ הזה, ולכן אי אפשר לחפש בו.", title.replace('<', "&lt;"))
            }
            Err(e) => {
                rep.left_out.push((b.rel.clone(), format!("{e:#}")));
                continue;
            }
        };
        if pdf && text.contains("אין שכבת טקסט (כנראה סריקה") {
            rep.no_text.push((b.rel.clone(), "a scan without a text layer".into()));
        }
        let lines: Vec<String> = text.split('\n').map(|l| l.trim_end_matches('\r').to_string()).collect();
        w.add(BookIn { work: work.clone(), title, authors: b.authors.clone(), category: b.category.clone(), ord: b.ord, source: source.into(), license: license.into(), lines, meta: serde_json::json!({}) })?;
        if pdf {
            files.push((work, path));
        }
        rep.books += 1;
    }
    w.flush()?;
    for (work, path) in files {
        let id = w.book_id(&work).ok_or_else(|| anyhow!("no book for {work}"))?;
        w.add_file(id, "application/pdf", &path)?;
        rep.files += 1;
    }
    w.finish()?;
    Ok(rep)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_list_is_read_with_defaults() {
        let m = read_map("# comment\n\nספרים\\א.pdf\tספר א\tהלכה / רמבם\t3\n ב.txt \t\t\t\twork-b\tר' א, ר' ב\n").unwrap();
        assert_eq!(m[0], FolderBook { rel: "ספרים/א.pdf".into(), title: "ספר א".into(), category: vec!["הלכה".into(), "רמבם".into()], ord: 3, ..Default::default() });
        assert_eq!(m[1].rel, "ב.txt");
        assert_eq!(m[1].ord, 1);
        assert_eq!(m[1].work, "work-b");
        assert_eq!(m[1].authors, vec!["ר' א", "ר' ב"]);
        assert!(read_map("a.txt\tx\ty\tשלוש").is_err());
    }
}
