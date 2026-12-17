//! One entry point for the user interface: `call(command, args) -> JSON`.
//! The Tauri app and the development server both use it, so they behave identically.

use crate::engine::{Engine, SearchOpts, Settings};
use crate::{fsx, ocr, okpack, otzdb, platform};
use anyhow::{anyhow, Result};
use serde_json::{json, Value};
use std::sync::Arc;

fn s<'a>(a: &'a Value, k: &str) -> Result<&'a str> {
    a.get(k).and_then(|v| v.as_str()).ok_or_else(|| anyhow!("חסר הפרמטר {k}"))
}

pub fn call(e: &Arc<Engine>, cmd: &str, a: &Value) -> Result<Value> {
    // light commands run many times a second; the heavy ones are noted while they run,
    // so that a request that closes the program is known (and refused) after the restart
    const LIGHT: &[&str] = &["fs_stat", "fs_list", "settings", "status", "list", "has_word", "touch", "history_add", "info", "last_crash", "bad_files", "stats", "scanned", "fs_walk", "fs_heads", "corpus_sync", "corpus_status", "corpus_search", "corpus_find", "qk_find", "dup_status", "dup_stop", "pack_download_status", "pack_dir", "pack_download_stop", "user_all", "user_put", "mark_ranges", "pdf_available", "pdf_open", "pdf_text", "pdf_links", "pdf_layer", "pdf_outline", "pdf_meta", "pdf_close"];
    if LIGHT.contains(&cmd) {
        return call0(e, cmd, a);
    }
    let key = match cmd {
        "otzdb_book" => format!("otzdb#{}", a.get("id").and_then(|v| v.as_i64()).unwrap_or(0)),
        "pack_book" => format!("pack#{}#{}", a.get("path").and_then(|v| v.as_str()).unwrap_or(""), a.get("id").and_then(|v| v.as_i64()).unwrap_or(0)),
        "pack_catalog" => "pack_catalog".to_string(),
        "book_text" | "book_open" | "book_refs" => crate::booktext::Src::from_args(a).map(|s| s.key()).unwrap_or_default(),
        _ => a.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string(),
    };
    let id = e.guard.begin(format!("call {cmd}\t{key}"));
    let r = call0(e, cmd, a);
    e.guard.end(id);
    r
}

/// Commands whose answer is bytes, not JSON (the window gets them as they are): `pdf_page`, a page of a PDF
/// as a picture (crate::pdfview::page).
pub fn call_bin(e: &Arc<Engine>, cmd: &str, a: &Value) -> Result<Vec<u8>> {
    match cmd {
        "pdf_page" => crate::pdfview::page(&e.data_dir, a),
        _ => Err(anyhow!("פקודה לא מוכרת: {cmd}")),
    }
}

fn call0(e: &Arc<Engine>, cmd: &str, a: &Value) -> Result<Value> {
    Ok(match cmd {
        "settings" => serde_json::to_value(e.settings())?,
        "save_settings" => {
            let st: Settings = serde_json::from_value(a.get("settings").cloned().unwrap_or_default())?;
            e.save_settings(st)?;
            serde_json::to_value(e.settings())?
        }
        "status" => serde_json::to_value(e.progress())?,
        // what the program was doing when it was closed abnormally last time (once)
        "last_crash" => e.guard.take_report(),
        "bad_files" => json!(e.guard.bad_files()),
        "stats" => e.stats(),
        "scan" => {
            e.start_scan();
            json!(true)
        }
        "stop" => {
            e.stop();
            json!(true)
        }
        "rebuild" => {
            e.rebuild()?;
            json!(true)
        }
        "search" => {
            let o: SearchOpts = serde_json::from_value(a.clone())?;
            serde_json::to_value(e.search(&o))?
        }
        "text" => json!(e.text_of(s(a, "path")?)?),
        "info" => e.file_info(s(a, "path")?).unwrap_or(Value::Null),
        "open" => {
            let p = s(a, "path")?;
            platform::open_default(p)?;
            e.touch("recent", p, true)?;
            json!(true)
        }
        "open_word" => {
            let p = s(a, "path")?;
            platform::open_in_word(p)?;
            e.touch("recent", p, true)?;
            json!(true)
        }
        "reveal" => {
            platform::reveal(s(a, "path")?)?;
            json!(true)
        }
        // a book's own file kept in a pack (a PDF), opened in the computer's own program: copied into the
        // program's temporary folder first (the user's files are never touched)
        "pack_file_open" => {
            let id = a.get("id").and_then(|v| v.as_i64()).ok_or_else(|| anyhow::anyhow!("no id"))?;
            let name: String = a.get("name").and_then(|v| v.as_str()).unwrap_or("book").chars().map(|c| if "<>:\"/\\|?*".contains(c) || c.is_control() { '_' } else { c }).take(80).collect();
            let dest = e.data_dir.join("tmp").join(format!("{}-{id}.pdf", name.trim()));
            crate::okpack::file_copy_out(s(a, "pack")?, id, &dest)?;
            platform::open_default(&dest.to_string_lossy())?;
            json!(dest.to_string_lossy())
        }
        "open_url" => {
            platform::open_url(s(a, "url")?)?;
            json!(true)
        }
        "wipe" => {
            e.wipe()?;
            json!(true)
        }
        "has_word" => json!(platform::has_word()),
        "history_add" => {
            e.add_history(s(a, "q")?, a.get("opts").unwrap_or(&Value::Null))?;
            json!(true)
        }
        "list" => e.list(s(a, "which")?)?,
        "touch" => {
            e.touch(s(a, "which")?, s(a, "path")?, a.get("on").and_then(|v| v.as_bool()).unwrap_or(true))?;
            json!(true)
        }
        "clear" => {
            e.clear(s(a, "which")?)?;
            json!(true)
        }
        "export" => {
            let o: SearchOpts = serde_json::from_value(a.get("opts").cloned().unwrap_or_default())?;
            json!(e.export(&o, s(a, "file")?)?)
        }
        "scanned" => json!(e.scanned_files()),
        "set_text" => {
            e.set_text(s(a, "path")?, s(a, "text")?, a.get("status").and_then(|v| v.as_str()).unwrap_or("ocr"))?;
            json!(true)
        }
        "ocr_available" => json!(ocr::available()),
        "ocr_image" => {
            // a page image (PNG, base64) drawn by the viewer
            let b64 = s(a, "png")?;
            let bytes = b64_decode(b64)?;
            json!(ocr::recognize_png(&bytes)?)
        }
        // ---- direct file access for the reader
        "fs_list" => fsx::list(s(a, "path")?)?,
        "fs_stat" => fsx::stat(s(a, "path")?),
        "fs_sig" => fsx::sig(s(a, "path")?)?,
        // Otzaria links: a short summary for the whole library, full links only per book
        // (the packs' links: only the pairs of a commentary or translation and its book — the window needs no more,
        // the line links of a book come with otz_lines and the library's matching (lib_links) reads them all here)
        "otz_summary" if crate::packlinks::is_packs(s(a, "path")?) => crate::packlinks::summary_for_window(s(a, "path")?)?,
        "otz_summary" => crate::otzlinks::summary(s(a, "path")?, &e.data_dir.join("otzlinks.sqlite"))?,
        "otz_pairs" => {
            let keys: Vec<(String, String)> = serde_json::from_value(a.get("keys").cloned().unwrap_or_default())?;
            crate::otzlinks::pairs(s(a, "path")?, &e.data_dir.join("otzlinks.sqlite"), &keys)?
        }
        "fs_walk" => fsx::walk(s(a, "path")?)?,
        "fs_heads" => {
            let paths: Vec<String> = serde_json::from_value(a.get("paths").cloned().unwrap_or_default())?;
            fsx::heads(paths, a.get("n").and_then(|v| v.as_u64()).unwrap_or(1500) as usize)
        }
        "otzdb_open" => otzdb::open(s(a, "path")?)?,
        "otzdb_book" => json!(otzdb::book_text(s(a, "path")?, a.get("id").and_then(|v| v.as_i64()).unwrap_or(0), a.get("lines").and_then(|v| v.as_i64()))?),
        "pack_open" => okpack::open(s(a, "path")?)?,
        "pack_catalog" => {
            let paths: Vec<String> = serde_json::from_value(a.get("paths").cloned().unwrap_or_default())?;
            okpack::catalog(&paths)?
        }
        "pack_book" => json!(okpack::book_text(s(a, "path")?, a.get("id").and_then(|v| v.as_i64()).unwrap_or(0))?),
        "pack_version" => okpack::version_info(std::path::Path::new(s(a, "path")?))?,
        "pack_credits" => okpack::credits(std::path::Path::new(s(a, "path")?))?,
        "pack_sha256" => json!(okpack::sha256_file(std::path::Path::new(s(a, "path")?))?),
        "pack_apply_delta" => {
            let delta = std::path::Path::new(s(a, "delta")?);
            okpack::apply_delta(std::path::Path::new(s(a, "old")?), delta, std::path::Path::new(s(a, "out")?))?;
            // the downloaded delta is not needed any more (only a file of the program's own folder is deleted)
            if crate::packget::is_ours(&e.data_dir, delta) {
                let _ = std::fs::remove_file(delta);
            }
            okpack::version_info(std::path::Path::new(s(a, "out")?))?
        }
        "net_json" => crate::packget::get_json(a)?,
        "pack_download" => crate::packget::start(a)?,
        "pack_download_status" => crate::packget::status(a)?,
        "pack_download_stop" => crate::packget::stop(a)?,
        "pack_dir" => json!(crate::packget::dir(&e.data_dir).to_string_lossy()),
        "fonts_list" => crate::fonts::list(a),
        // backups of the reader's settings (<data>/backups), and reading a settings file the user chose
        "settings_backup" => crate::backup::save(&e.data_dir, s(a, "text")?, a.get("auto").and_then(|v| v.as_bool()).unwrap_or(false), a.get("note").and_then(|v| v.as_str()).unwrap_or(""))?,
        // where the search window's preview marks the found words (the window has no Hebrew rules of its own)
        "mark_ranges" => crate::snippet::mark_ranges(a)?,
        "user_all" => crate::store::all(&e.data_dir)?,
        "user_put" => crate::store::put(&e.data_dir, a)?,
        "settings_backups" => crate::backup::list(&e.data_dir)?,
        "settings_backup_read" => crate::backup::read(&e.data_dir, s(a, "name")?)?,
        "settings_backup_remove" => crate::backup::remove(&e.data_dir, s(a, "name")?)?,
        "read_text_file" => crate::backup::read_file(s(a, "path")?)?,
        "pack_import" => crate::packget::import_start(&e.data_dir, a)?,
        "pack_export" => crate::packget::export_start(&e.data_dir, a)?,
        "pack_update_file" => crate::packget::update_file_start(a)?,
        "pack_index_download" => crate::packget::start_index(&e.data_dir, a)?,
        "pack_remove" => crate::packget::remove(&e.data_dir, a)?,
        // the PDF viewer's engine (PDFium, crate::pdfview); a page's picture comes through `call_bin`
        "pdf_available" => crate::pdfview::available(&e.data_dir),
        "pdf_open" | "pdf_text" | "pdf_links" | "pdf_layer" | "pdf_outline" | "pdf_meta" | "pdf_close" => crate::pdfview::call(&e.data_dir, cmd, a)?,
        "pdf_export" => crate::pdfview::export(&e.data_dir, a)?,
        // the ready search index of a pack that came without one (crate::packindex)
        "pack_index_build" => crate::packindex::start(&e.data_dir, a)?,
        "pack_index_ensure" => crate::packindex::ensure(&e.data_dir, a)?,
        "pack_index_status" => crate::packindex::status(&e.data_dir, a)?,
        "pack_is_ours" => json!(crate::packget::is_ours(&e.data_dir, std::path::Path::new(s(a, "path")?))),
        "pack_swap" => json!({ "now": okpack::swap_or_defer(std::path::Path::new(s(a, "target")?), std::path::Path::new(s(a, "new")?))? }),
        "pack_sections" => okpack::sections(s(a, "path")?, a.get("id").and_then(|v| v.as_i64()).unwrap_or(0))?,
        "pack_links" => okpack::book_links(s(a, "path")?, a.get("id").and_then(|v| v.as_i64()).unwrap_or(0))?,
        "pack_link_pairs" => okpack::link_pairs(s(a, "path")?)?,
        "pack_relations" => okpack::relations(s(a, "path")?)?,
        "pack_book_meta" => okpack::book_meta(s(a, "path")?, a.get("id").and_then(|v| v.as_i64()).unwrap_or(0))?,
        "pack_extra" => okpack::book_extra(s(a, "path")?, a.get("id").and_then(|v| v.as_i64()).unwrap_or(0), s(a, "key")?)?,
        "save_text" => {
            std::fs::write(s(a, "path")?, s(a, "text")?)?;
            json!(true)
        }
        // a book in the reader's format, from any kind of file (converted once, then kept on the disk)
        "book_text" => {
            let bt = crate::booktext::get(&e.data_dir, &crate::booktext::Src::from_args(a)?)?;
            json!({ "text": bt.text, "bib": bt.bib })
        }
        // a book ready to show: its lines, headings, addresses and units
        "book_open" => {
            let src = crate::booktext::Src::from_args(a)?;
            let bt = crate::booktext::get(&e.data_dir, &src)?;
            let title = a.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let p = std::sync::Arc::new(crate::bookparse::parse_book(&bt.text, title));
            let mut b = p.to_json();
            crate::bookmap::remember(&src, title, p);
            b["bib"] = bt.bib.unwrap_or(Value::Null);
            // the references written in it, resolved to the library's books (the window links only these)
            b["refs"] = Value::Array(crate::refs::of_book(&bt.text));
            b
        }
        // the same references alone (after the library's names changed)
        "book_refs" => {
            let bt = crate::booktext::get(&e.data_dir, &crate::booktext::Src::from_args(a)?)?;
            json!({ "refs": crate::refs::of_book(&bt.text) })
        }
        // the reader's "חיפוש בטקסט": the lines of the given books that match, a slice at a time
        "text_grep" => crate::grep::grep(&e.data_dir, a)?,
        // which lines of a commentary go with which place of its base text (the reader's mapOnto)
        "book_map" => crate::bookmap::map(&e.data_dir, a)?,
        // only some lines of a book (a commentary's words on the chapter shown beside its base text)
        "book_lines" => crate::bookmap::lines(&e.data_dir, a)?,
        // the same for many books at once, side by side, below normal priority (the next chapter, made ready ahead)
        "book_lines_many" => crate::bookmap::lines_many(&e.data_dir, a)?,
        // the Otzaria links of every line of a book (the reader's otzLinksFor)
        "otz_lines" => crate::bookmap::otz_lines(&e.data_dir, a)?,
        // the duplicates tool, in the background
        "dup_start" => crate::dups::start(&e.data_dir, a)?,
        "feedback_ready" => crate::feedback::ready(),
        "feedback_send" => crate::feedback::send(&e.data_dir, a)?,
        "feedback_flush" => crate::feedback::flush(&e.data_dir)?,
        "feedback_pending" => crate::feedback::pending(&e.data_dir),
        "screen_capture" => crate::feedback::capture()?,
        "dictate" => crate::feedback::dictate()?,
        "dup_status" => crate::dups::status(),
        // the tool "ירוץ קורא" (crate::yk): the masechtot of the installed library as lesson pages, and the user's own
        // corrections, explanations, translations and media, kept in <data>/yk
        c if c.starts_with("mikdash_") => crate::mikdash::call(&e.data_dir, c, a)?,
        // the tool "הכי גרסינן": the readings of the Bavli and the Rambam in their witnesses (crate::garsinan)
        c if c.starts_with("garsinan_") => crate::garsinan::call(&e.data_dir, c, a)?,
        c if c.starts_with("yk_") => crate::yk::call(&e.data_dir, c, a)?,
        // the tool "לוח שנה" (crate::hcal): the Hebrew calendar and the times of the day (`hcal_*`: `cal_*` are calc's)
        c if c.starts_with("hcal_") => crate::hcal::call(&e.data_dir, c, a)?,
        "measures" => crate::measures::measures(),
        // the tool "חישובים" (crate::calc): dates, the counts of years, gematria
        c if c.starts_with("cal_") || c.starts_with("gem") => crate::calc::call(&e.data_dir, c, a)?,
        "measure" => {
            let st = |k: &str| a.get(k).and_then(|v| v.as_str()).unwrap_or("");
            let off: Vec<String> = a.get("off").and_then(|v| v.as_array()).map(|l| l.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
            crate::measures::measure(st("kind"), a.get("value").and_then(|v| v.as_f64()).unwrap_or(1.0), st("from"), st("to"), &off)?
        }
        "dup_stop" => crate::dups::stop(),
        "qk_index" => crate::library::qk_index(a)?,
        "qk_find" => crate::library::qk_find(a)?,
        // which books are editions, commentaries and translations of which (the reader's buildLinks)
        // the library's list of books (the reader's scanLibrary); the next two name its books by number
        "lib_scan" => crate::libscan::scan(&e.data_dir, a)?,
        "lib_dates" => crate::libscan::memo(
            "dates",
            a,
            None,
            || match crate::libscan::dates_files(a) {
                Some(files) => json!({ "files": files }),
                None => json!({ "files": a.get("files").cloned().unwrap_or_default() }),
            },
            crate::bookmeta::dates,
        )?,
        "meta_find" => crate::bookmeta::find(a)?,
        "lib_links" => {
            // with the Otzaria links folder: which of its commentaries go on which books
            // (of the packs' links only the pairs otz_candidates keeps: the window's summary, a small part of them)
            let otz = a.get("otz").and_then(|v| v.as_str()).and_then(|p| {
                if crate::packlinks::is_packs(p) {
                    crate::packlinks::summary_for_window(p).ok()
                } else {
                    crate::otzlinks::summary(p, &e.data_dir.join("otzlinks.sqlite")).ok()
                }
            });
            let pairs = otz.as_ref().and_then(|s| s.get("pairs"));
            // the kept answer is known by the summary's own version, never by writing its rows out again
            let ver = otz.as_ref().map(|s| json!([s["built"], s["files"], s["links"], s["pairs"].as_array().map_or(0, |p| p.len())]));
            let (v, key, hit) = crate::libscan::memo_k(
                "links",
                a,
                ver.as_ref(),
                || match crate::libscan::links_files(a) {
                    Some(files) => json!({ "files": files }),
                    None => json!({ "files": a.get("files").cloned().unwrap_or_default() }),
                },
                |input| crate::library::links(input, pairs),
            )?;
            // the library's names (for resolving references) are this answer's, also when it was kept from before
            if hit {
                crate::library::recall_known(key, &v, || crate::libscan::links_files(a).unwrap_or_else(|| a.get("files").cloned().unwrap_or_default()));
            } else {
                crate::library::keep_known(key);
            }
            v
        }
        // the synopsis: Excel files, words of witnesses, paragraphs of a source and its translation
        "xlsx_read" => crate::synopsis::read_xlsx(s(a, "path")?)?,
        "align_rows" => crate::synopsis::align_rows_many(a)?,
        "align_pars" => crate::synopsis::align_pars_many(a)?,
        "text_compare" => crate::synopsis::text_compare_cmd(a)?,
        "book_parse" => {
            let text = s(a, "text")?;
            let mut b = crate::bookparse::parse(text, a.get("title").and_then(|v| v.as_str()).unwrap_or(""));
            if b.is_object() {
                b["refs"] = Value::Array(crate::refs::of_book(text));
            }
            b
        }
        "corpus_sync" => crate::corpus::get(&e.data_dir)?.sync(a)?,
        "corpus_status" => crate::corpus::get(&e.data_dir)?.status(),
        "corpus_search" => crate::corpus::get(&e.data_dir)?.search(a)?,
        "corpus_find" => crate::corpus::get(&e.data_dir)?.find(a)?,
        "corpus_scan" => crate::corpus::get(&e.data_dir)?.scan(a)?,
        "refs_to" => crate::corpus::get(&e.data_dir)?.refs_to(s(a, "path")?)?,
        _ => return Err(anyhow!("פקודה לא מוכרת: {cmd}")),
    })
}

pub(crate) fn b64_decode(s: &str) -> Result<Vec<u8>> {
    let s = s.split(',').next_back().unwrap_or(s);
    let mut out = Vec::with_capacity(s.len() * 3 / 4);
    let mut buf = 0u32;
    let mut bits = 0;
    for c in s.bytes() {
        let v = match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' | b'\n' | b'\r' | b' ' => continue,
            _ => return Err(anyhow!("base64 לא תקין")),
        } as u32;
        buf = (buf << 6) | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
            buf &= (1 << bits) - 1;
        }
    }
    Ok(out)
}
