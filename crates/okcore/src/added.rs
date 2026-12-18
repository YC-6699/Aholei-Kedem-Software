//! The books the user added in the program itself ("הוספת ספרים": files chosen there, or dropped on the window).
//!
//! The program keeps a copy of each in `<data>/added`, and that folder is a place of the library like any folder of
//! the user's, so a book added there is listed, opened, converted and searched as every book is. The window has only
//! the file's bytes (a dropped or chosen file comes without its path), so it sends them, part by part (`added_put`);
//! the user's own file is only read, by the window. A file being sent waits in `<data>/added-part` until its last
//! part came, so the library never lists half a book.
//!
//! (Until Dec 2026 the window kept these files inside its own storage, where the engine could not read them: such a
//! book was listed and could not be opened. The window sends the ones it still holds here once.)

use crate::contract::Nothing;
use anyhow::{bail, Result};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};

fn dir(data_dir: &Path) -> PathBuf {
    data_dir.join("added")
}
fn part_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("added-part")
}

/// A book's name is a file's name and nothing else: never a path out of the folder.
fn safe(name: &str) -> Result<&str> {
    let n = name.trim();
    if n.is_empty() || n.starts_with('.') || n.contains(['/', '\\', ':']) || n.chars().any(|c| c.is_control()) {
        bail!("שם הקובץ אינו תקין: {name}");
    }
    Ok(n)
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub(crate) struct AddedInfo {
    /// the folder of the added books (made when it is not there yet)
    dir: String,
    /// the books in it, by name
    files: Vec<AddedFile>,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub(crate) struct AddedFile {
    name: String,
    #[cfg_attr(test, ts(type = "number"))]
    size: u64,
}

/// The folder of the added books and what is in it.
pub(crate) fn added_info(data_dir: &Path, _: Nothing) -> Result<AddedInfo> {
    let d = dir(data_dir);
    std::fs::create_dir_all(&d)?;
    let mut files: Vec<AddedFile> =
        std::fs::read_dir(&d)?.flatten().filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false)).map(|e| AddedFile { name: e.file_name().to_string_lossy().into_owned(), size: e.metadata().map(|m| m.len()).unwrap_or(0) }).collect();
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(AddedInfo { dir: d.to_string_lossy().into_owned(), files })
}

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub(crate) struct AddedPutArgs<'a> {
    name: String,
    /// this part of the file, as base64 (a book may be a PDF of hundreds of MB: it stays in the request)
    b64: &'a str,
    /// how many bytes of the file were sent before this part (0 begins it)
    #[cfg_attr(test, ts(type = "number"))]
    at: u64,
    /// this is the file's last part: the book is put in its place
    last: bool,
}

/// A part of an added book → how many bytes of it are here now. A book of the same name is replaced by the new one,
/// when its last part came.
pub(crate) fn added_put(data_dir: &Path, a: AddedPutArgs) -> Result<u64> {
    let name = safe(&a.name)?;
    let bytes = crate::api::b64_decode(a.b64)?;
    let (pd, d) = (part_dir(data_dir), dir(data_dir));
    std::fs::create_dir_all(&pd)?;
    let part = pd.join(name);
    let have = if a.at == 0 { 0 } else { std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0) };
    if have != a.at {
        let _ = std::fs::remove_file(&part);
        bail!("הקובץ {name} לא הועבר בשלמותו, נסו להוסיף אותו שוב");
    }
    let mut f = if a.at == 0 { std::fs::File::create(&part)? } else { std::fs::OpenOptions::new().append(true).open(&part)? };
    f.write_all(&bytes)?;
    f.flush()?;
    drop(f);
    let now = have + bytes.len() as u64;
    if a.last {
        std::fs::create_dir_all(&d)?;
        let to = d.join(name);
        if std::fs::rename(&part, &to).is_err() {
            // Windows refuses to rename over a file something reads this moment
            std::fs::copy(&part, &to)?;
            let _ = std::fs::remove_file(&part);
        }
    }
    Ok(now)
}

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub(crate) struct AddedName {
    name: String,
}

/// Takes an added book out of the program: the program's own copy is deleted (the user's file was never touched).
pub(crate) fn added_remove(data_dir: &Path, a: AddedName) -> Result<bool> {
    Ok(std::fs::remove_file(dir(data_dir).join(safe(&a.name)?)).is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::run;
    use serde_json::json;

    #[test]
    fn a_book_sent_in_parts_is_listed_only_when_whole_and_replaces_one_of_its_name() {
        let t = tempfile::tempdir().unwrap();
        let d = t.path();
        let names = |d: &Path| added_info(d, Nothing {}).unwrap().files.iter().map(|f| (f.name.clone(), f.size)).collect::<Vec<_>>();
        assert!(names(d).is_empty());
        // "ABC" then "DEF": listed only after the last part
        assert_eq!(run(added_put, d, &json!({ "name": "ספר.txt", "b64": "QUJD", "at": 0, "last": false })).unwrap(), json!(3));
        assert!(names(d).is_empty());
        assert_eq!(run(added_put, d, &json!({ "name": "ספר.txt", "b64": "REVG", "at": 3, "last": true })).unwrap(), json!(6));
        assert_eq!(names(d), vec![("ספר.txt".to_string(), 6)]);
        assert_eq!(std::fs::read(dir(d).join("ספר.txt")).unwrap(), b"ABCDEF");
        // the same name again: the new file takes its place
        run(added_put, d, &json!({ "name": "ספר.txt", "b64": "QUJD", "at": 0, "last": true })).unwrap();
        assert_eq!(names(d), vec![("ספר.txt".to_string(), 3)]);
        // a part that does not continue what is here is refused, and the file begun is dropped
        run(added_put, d, &json!({ "name": "אחר.txt", "b64": "QUJD", "at": 0, "last": false })).unwrap();
        assert!(run(added_put, d, &json!({ "name": "אחר.txt", "b64": "QUJD", "at": 7, "last": true })).is_err());
        assert!(!part_dir(d).join("אחר.txt").exists());
        assert_eq!(names(d).len(), 1);
        // removing deletes the program's copy
        assert_eq!(run(added_remove, d, &json!({ "name": "ספר.txt" })).unwrap(), json!(true));
        assert_eq!(run(added_remove, d, &json!({ "name": "ספר.txt" })).unwrap(), json!(false));
        assert!(names(d).is_empty());
    }

    #[test]
    fn a_name_is_never_a_path() {
        let t = tempfile::tempdir().unwrap();
        for bad in ["", "..", "../x.txt", "a/b.txt", "a\\b.txt", "C:x.txt", ".hidden"] {
            assert!(run(added_put, t.path(), &json!({ "name": bad, "b64": "QUJD", "at": 0, "last": true })).is_err(), "{bad}");
            assert!(run(added_remove, t.path(), &json!({ "name": bad })).is_err(), "{bad}");
        }
        assert!(!t.path().join("x.txt").exists());
    }
}
