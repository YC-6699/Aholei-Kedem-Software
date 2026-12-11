//! packtool – builds and inspects book packs (.okpack).
//!
//!   packtool build-otzaria <books folder> <out.okpack> [--metadata metadata.json] [--id ID] [--name NAME]
//!                          [--priority N] [--kind open|extra|private] [--version V] [--prefix WORK_PREFIX]
//!                          [--source TEXT] [--license TEXT] [--update-url URL]
//!   packtool info <pack.okpack>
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
        Some("info") => {
            let p = args.get(1).ok_or_else(|| anyhow!("missing the pack"))?;
            let v = okpack::open(p)?;
            println!("{}", serde_json::to_string_pretty(&serde_json::json!({ "meta": v["meta"], "categories": v["cats"].as_array().map(|a| a.len()), "books": v["books"].as_array().map(|a| a.len()) }))?);
        }
        Some("text") => {
            let p = args.get(1).ok_or_else(|| anyhow!("missing the pack"))?;
            let id: i64 = args.get(2).and_then(|s| s.parse().ok()).ok_or_else(|| anyhow!("missing the book id"))?;
            println!("{}", okpack::book_text(p, id)?);
        }
        _ => bail!("usage: packtool build-otzaria <books> <out.okpack> [options] | info <pack> | text <pack> <id>"),
    }
    Ok(())
}
