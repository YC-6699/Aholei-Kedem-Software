//! packtool – builds and inspects book packs (.okpack).
//!
//!   packtool build-otzaria <books folder> <out.okpack> [--metadata metadata.json] [--id ID] [--name NAME]
//!                          [--priority N] [--kind open|extra|private] [--version V] [--prefix WORK_PREFIX]
//!                          [--source TEXT] [--license TEXT] [--update-url URL]
//!   packtool build-otzaria-db <seforim.db> <out.okpack> [same options] [--report report.json]
//!   packtool diff <old.okpack> <new.okpack> <out.okdelta>
//!   packtool apply <old.okpack> <update.okdelta> <out.okpack>
//!   packtool manifest <pack.okpack> <base url> <out.json> [--delta file.okdelta]...
//!   packtool verify <pack.okpack>      reads every book back and checks it against the source's fingerprint
//!   packtool set <pack.okpack> <key> <value>   e.g. a private pack's update_token
//!   packtool info <pack.okpack>
//!   packtool catalog <pack.okpack>...   the packs joined as the program shows them (JSON)
//!   packtool order <pack.okpack> <order.json>   the library's own order (okcore::okorder), applied in place
//!   packtool text <pack.okpack> <book id>

use anyhow::{anyhow, bail, Result};
use okcore::okpack::{self, OtzariaSource, PackMeta};
use std::path::PathBuf;

fn flag(args: &[String], name: &str) -> Option<String> {
    args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned()
}

fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("build-otzaria") => {
            let books = PathBuf::from(args.get(1).ok_or_else(|| anyhow!("missing the books folder"))?);
            let out = PathBuf::from(args.get(2).ok_or_else(|| anyhow!("missing the output file"))?);
            let meta = PackMeta {
                id: flag(&args, "--id").unwrap_or_else(|| "otzaria".into()),
                name: flag(&args, "--name").unwrap_or_else(|| "אוצריא".into()),
                priority: flag(&args, "--priority").and_then(|p| p.parse().ok()).unwrap_or(10),
                kind: flag(&args, "--kind").unwrap_or_else(|| "open".into()),
                version: flag(&args, "--version").unwrap_or_default(),
                update_url: flag(&args, "--update-url").unwrap_or_default(),
            };
            let src = OtzariaSource {
                books,
                metadata: flag(&args, "--metadata").map(PathBuf::from),
                work_prefix: flag(&args, "--prefix").unwrap_or_else(|| meta.id.clone()),
                source: flag(&args, "--source").unwrap_or_default(),
                license: flag(&args, "--license").unwrap_or_default(),
            };
            let t = std::time::Instant::now();
            let n = okpack::build_from_otzaria(&src, &out, meta)?;
            let size = std::fs::metadata(&out).map(|m| m.len()).unwrap_or(0);
            println!("{n} books, {:.1} MB, {:.1}s", size as f64 / 1e6, t.elapsed().as_secs_f64());
        }
        Some("build-otzaria-db") => {
            let db = PathBuf::from(args.get(1).ok_or_else(|| anyhow!("missing seforim.db"))?);
            let out = PathBuf::from(args.get(2).ok_or_else(|| anyhow!("missing the output file"))?);
            let meta = PackMeta {
                id: flag(&args, "--id").unwrap_or_else(|| "otzaria".into()),
                name: flag(&args, "--name").unwrap_or_else(|| "אוצריא".into()),
                priority: flag(&args, "--priority").and_then(|p| p.parse().ok()).unwrap_or(10),
                kind: flag(&args, "--kind").unwrap_or_else(|| "open".into()),
                version: flag(&args, "--version").unwrap_or_default(),
                update_url: flag(&args, "--update-url").unwrap_or_default(),
            };
            let prefix = flag(&args, "--prefix").unwrap_or_else(|| meta.id.clone());
            let t = std::time::Instant::now();
            let (n, skipped) = okpack::build_from_otzaria_db(&db, &out, meta, &prefix, &flag(&args, "--source").unwrap_or_default(), &flag(&args, "--license").unwrap_or_default())?;
            let size = std::fs::metadata(&out).map(|m| m.len()).unwrap_or(0);
            println!("{n} books, {} left out, {:.1} MB, {:.1}s", skipped.len(), size as f64 / 1e6, t.elapsed().as_secs_f64());
            if let Some(r) = flag(&args, "--report") {
                let v: Vec<serde_json::Value> = skipped.iter().map(|(t, why)| serde_json::json!({ "title": t, "why": why })).collect();
                std::fs::write(r, serde_json::to_string_pretty(&serde_json::json!({ "books": n, "size": size, "seconds": t.elapsed().as_secs(), "left_out": v }))?)?;
            }
        }
        Some("set") => {
            let (p, k, v) = (args.get(1), args.get(2), args.get(3));
            let (Some(p), Some(k), Some(v)) = (p, k, v) else { bail!("usage: set <pack> <key> <value>") };
            okpack::set_key(&PathBuf::from(p), k, v)?;
        }
        Some("catalog") => {
            println!("{}", serde_json::to_string(&okpack::catalog(&args[1..])?)?);
        }
        Some("order") => {
            let (Some(p), Some(r)) = (args.get(1), args.get(2)) else { bail!("usage: order <pack> <order.json>") };
            let rules: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(r)?)?;
            let rep = okcore::okorder::apply(&PathBuf::from(p), &rules)?;
            println!("{}", serde_json::to_string_pretty(&rep)?);
        }
        Some("fixes") => {
            let (Some(p), Some(d)) = (args.get(1), args.get(2)) else { bail!("usage: fixes <pack> <folder of corrections>") };
            let rep = okcore::fixes::apply_dir(&PathBuf::from(p), &PathBuf::from(d))?;
            println!("{}", serde_json::to_string_pretty(&rep)?);
        }
        Some("fix-make") => {
            let (Some(p), Some(w), Some(f)) = (args.get(1), args.get(2), args.get(3)) else { bail!("usage: fix-make <pack> <work id> <corrected text file> [note]") };
            let fix = okcore::fixes::make_for(p, w, &std::fs::read_to_string(f)?, args.get(4).map(String::as_str).unwrap_or(""))?;
            println!("{}", serde_json::to_string_pretty(&fix)?);
        }
        Some("text-work") => {
            let (Some(p), Some(w)) = (args.get(1), args.get(2)) else { bail!("usage: text-work <pack> <work id>") };
            let (id, _) = okpack::book_by_work(p, w)?.ok_or_else(|| anyhow!("no book {w} in the pack"))?;
            println!("{}", okpack::book_text(p, id)?);
        }
        Some("verify") => {
            let p = args.get(1).ok_or_else(|| anyhow!("usage: verify <pack>"))?;
            let t = std::time::Instant::now();
            let (n, bad) = okpack::verify(p)?;
            for (title, why) in &bad {
                eprintln!("DIFFERS: {title}: {why}");
            }
            println!("{n} books checked, {} differ, {:.1}s", bad.len(), t.elapsed().as_secs_f64());
            if !bad.is_empty() {
                bail!("{} books differ from their source", bad.len());
            }
        }
        Some("diff") => {
            let a = |i: usize| args.get(i).map(PathBuf::from).ok_or_else(|| anyhow!("usage: diff <old> <new> <out>"));
            let (changed, kept) = okpack::diff(&a(1)?, &a(2)?, &a(3)?)?;
            println!("{changed} books in the update, {kept} unchanged");
        }
        Some("apply") => {
            let a = |i: usize| args.get(i).map(PathBuf::from).ok_or_else(|| anyhow!("usage: apply <old> <update> <out>"));
            okpack::apply_delta(&a(1)?, &a(2)?, &a(3)?)?;
            println!("{}", okpack::version_info(&a(3)?)?);
        }
        Some("manifest") => {
            let pack = PathBuf::from(args.get(1).ok_or_else(|| anyhow!("missing the pack"))?);
            let base = args.get(2).ok_or_else(|| anyhow!("missing the base url"))?.trim_end_matches('/').to_string();
            let out = PathBuf::from(args.get(3).ok_or_else(|| anyhow!("missing the output file"))?);
            let file = |p: &PathBuf| -> Result<serde_json::Value> {
                let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                Ok(serde_json::json!({ "name": name, "url": format!("{base}/{name}"), "size": std::fs::metadata(p)?.len(), "sha256": okpack::sha256_file(p)? }))
            };
            let v = okpack::version_info(&pack)?;
            let mut deltas = vec![];
            for (i, a) in args.iter().enumerate() {
                if a == "--delta" {
                    let d = PathBuf::from(args.get(i + 1).ok_or_else(|| anyhow!("--delta without a file"))?);
                    let dv = okpack::version_info(&d)?;
                    if dv["version"] != v["version"] {
                        bail!("{} updates to version {}, not to {}", d.display(), dv["version"], v["version"]);
                    }
                    let mut e = file(&d)?;
                    e["from"] = dv["delta_from"].clone();
                    deltas.push(e);
                }
            }
            let m = serde_json::json!({
                "format": okpack::FORMAT, "id": v["id"], "name": v["name"], "kind": v["kind"], "version": v["version"],
                "books_hash": v["books_hash"], "file": file(&pack)?, "deltas": deltas,
            });
            std::fs::write(&out, serde_json::to_string_pretty(&m)?)?;
            println!("{}", out.display());
        }
        Some("info") => {
            let p = args.get(1).ok_or_else(|| anyhow!("missing the pack"))?;
            let v = okpack::open(p)?;
            let mut meta = v["meta"].clone();
            if let Some(m) = meta.as_object_mut() {
                if m.contains_key("update_token") {
                    m.insert("update_token".into(), serde_json::json!("(set)"));
                }
                // long values (the alias rules) only by their size, so the counts below stay in view
                for (_, v) in m.iter_mut() {
                    if v.as_str().map(|s| s.len() > 200).unwrap_or(false) {
                        *v = serde_json::json!(format!("({} characters)", v.as_str().unwrap().chars().count()));
                    }
                }
            }
            let pairs = okpack::link_pairs(p)?;
            let links: i64 = pairs.as_array().map(|a| a.iter().map(|x| x[3].as_i64().unwrap_or(0)).sum()).unwrap_or(0);
            let mut kinds: std::collections::BTreeMap<String, i64> = Default::default();
            for x in pairs.as_array().into_iter().flatten() {
                *kinds.entry(x[2].as_str().unwrap_or("").to_string()).or_default() += x[3].as_i64().unwrap_or(0);
            }
            println!(
                "{}",
                serde_json::to_string_pretty(&serde_json::json!({
                    "meta": meta, "categories": v["cats"].as_array().map(|a| a.len()), "books": v["books"].as_array().map(|a| a.len()),
                    "link_pairs": pairs.as_array().map(|a| a.len()), "links": links, "links_by_kind": kinds,
                    "relations": okpack::relations(p)?.as_array().map(|a| a.len()),
                }))?
            );
        }
        Some("index") => {
            // the pack's ready search index, made by the program's own indexing code
            let p = args.get(1).ok_or_else(|| anyhow!("missing the pack"))?;
            let out = args.get(2).ok_or_else(|| anyhow!("missing the output folder"))?;
            let mut r = okcore::corpus::build_pack_index(std::path::Path::new(p), std::path::Path::new(out))?;
            r["corpus_version"] = serde_json::json!(okcore::corpus::VERSION);
            // --okindex <file>: also the file the program downloads (tar + zstd of the folder)
            if let Some(i) = args.iter().position(|a| a == "--okindex") {
                let f = args.get(i + 1).ok_or_else(|| anyhow!("missing the .okindex file"))?;
                okcore::corpus::pack_index_archive(std::path::Path::new(out), std::path::Path::new(f))?;
                let size = std::fs::metadata(f)?.len();
                r["okindex"] = serde_json::json!({ "size": size, "sha256": okcore::okpack::sha256_file(std::path::Path::new(f))? });
            }
            println!("{}", serde_json::to_string(&r)?);
        }
        Some("text") => {
            let p = args.get(1).ok_or_else(|| anyhow!("missing the pack"))?;
            let id: i64 = args.get(2).and_then(|s| s.parse().ok()).ok_or_else(|| anyhow!("missing the book id"))?;
            println!("{}", okpack::book_text(p, id)?);
        }
        _ => bail!("usage: packtool build-otzaria <books> <out.okpack> [options] | diff <old> <new> <out> | apply <old> <update> <out> | manifest <pack> <base url> <out.json> [--delta f] | set <pack> <key> <value> | fixes <pack> <dir> | fix-make <pack> <work> <corrected.txt> [note] | text-work <pack> <work> | verify <pack> | info <pack> | index <pack> <out dir> | text <pack> <id>"),
    }
    Ok(())
}
