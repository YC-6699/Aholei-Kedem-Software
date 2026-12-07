//! Otzaria's links folder (thousands of "<book>_links.json" files, often over a gigabyte)
//! read natively and in parallel, so the reader window never freezes while it is read.

use anyhow::Result;
use rayon::prelude::*;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;

#[derive(Deserialize)]
struct L {
    path_2: Option<String>,
    line_index_1: Option<f64>,
    line_index_2: Option<f64>,
    #[serde(rename = "Conection Type")]
    t1: Option<String>,
    #[serde(rename = "Connection Type")]
    t2: Option<String>,
    #[serde(rename = "type")]
    t3: Option<String>,
    #[serde(rename = "heRef_2")]
    he: Option<Value>,
}

const TYPES: [&str; 6] = ["commentary", "targum", "source", "footnotes", "reference", "other"];

/// Same as the reader's otzBase(): file name without folder, extension and "_links".
fn base(s: &str) -> String {
    let n = s.rsplit(['/', '\\']).next().unwrap_or("");
    let lower = n.to_lowercase();
    let mut n = n.to_string();
    for ext in [".txt", ".docx", ".doc", ".pdf", ".json"] {
        if lower.ends_with(ext) {
            n.truncate(n.len() - ext.len());
            break;
        }
    }
    if let Some(x) = n.strip_suffix("_links") {
        n = x.to_string();
    }
    n.trim().to_string()
}

struct Pair {
    l1: Vec<i32>,
    l2: Vec<i32>,
    ty: Vec<u8>,
    he: Vec<String>,
}

pub fn build(dir: &str) -> Result<Value> {
    let mut files = vec![];
    for e in std::fs::read_dir(dir)? {
        let Ok(e) = e else { continue };
        let name = e.file_name().to_string_lossy().to_string();
        if name.to_lowercase().ends_with("_links.json") {
            if let Ok(m) = e.metadata() {
                if m.is_file() && !crate::fsx::is_cloud(&m) {
                    files.push((name, e.path()));
                }
            }
        }
    }
    let parts: Vec<(String, Vec<(String, i32, i32, u8, String)>)> = files
        .par_iter()
        .filter_map(|(name, p)| {
            let bytes = std::fs::read(p).ok()?;
            let arr: Vec<L> = serde_json::from_slice(&bytes).ok()?;
            let src = base(name);
            let mut out = Vec::with_capacity(arr.len());
            for l in arr {
                let tgt = base(l.path_2.as_deref().unwrap_or(""));
                let (a, b) = (l.line_index_1.unwrap_or(0.0), l.line_index_2.unwrap_or(0.0));
                if tgt.is_empty() || !(a > 0.0) || !(b > 0.0) {
                    continue;
                }
                let t = l.t1.or(l.t2).or(l.t3).unwrap_or_default().to_lowercase();
                let ty = TYPES.iter().position(|x| *x == t).unwrap_or(5) as u8;
                let he = match l.he {
                    Some(Value::String(s)) => s,
                    Some(Value::Null) | None => String::new(),
                    Some(v) => v.to_string(),
                };
                out.push((tgt, a as i32, b as i32, ty, he));
            }
            Some((src, out))
        })
        .collect();
    let mut pairs: HashMap<(String, String), Pair> = HashMap::new();
    let mut order: Vec<(String, String)> = vec![];
    let mut links = 0usize;
    for (src, list) in parts {
        for (tgt, a, b, ty, he) in list {
            let k = (src.clone(), tgt);
            let p = pairs.entry(k.clone()).or_insert_with(|| {
                order.push(k);
                Pair { l1: vec![], l2: vec![], ty: vec![], he: vec![] }
            });
            p.l1.push(a);
            p.l2.push(b);
            p.ty.push(ty);
            p.he.push(he);
            links += 1;
        }
    }
    let out: Vec<Value> = order
        .into_iter()
        .map(|k| {
            let p = pairs.remove(&k).unwrap();
            json!({ "src": k.0, "tgt": k.1, "l1": p.l1, "l2": p.l2, "ty": p.ty, "he": p.he })
        })
        .collect();
    Ok(json!({ "pairs": out, "files": files.len(), "links": links }))
}
