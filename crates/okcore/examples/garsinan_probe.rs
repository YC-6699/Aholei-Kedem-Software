// A quick look at the data of the tool "הכי גרסינן": `cargo run --release -p okcore --example garsinan_probe -- <data.sqlite> <corpus> <book> [sub] <label>`
use serde_json::json;
fn main() -> anyhow::Result<()> {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let d = tempfile_dir();
    okcore::garsinan::call(&d, "garsinan_import", &json!({ "path": a[0] }))?;
    let (corpus, book) = (&a[1], &a[2]);
    let (sub, label) = if a.len() > 4 { (a[3].clone(), a[4].clone()) } else { (String::new(), a[3].clone()) };
    let f = okcore::garsinan::call(&d, "garsinan_find", &json!({ "corpus": corpus, "book": book, "sub": sub, "label": label }))?;
    let t = std::time::Instant::now();
    let u = okcore::garsinan::call(&d, "garsinan_unit", &json!({ "id": f["id"] }))?;
    eprintln!("{} ms, {} bytes", t.elapsed().as_millis(), u.to_string().len());
    let base = u["base"].as_u64().unwrap() as usize;
    let mut counts = [0usize; 7];
    for s in u["segs"].as_array().unwrap() {
        for row in s["c"].as_array().unwrap() {
            for c in row.as_array().unwrap() {
                counts[c.as_u64().unwrap() as usize] += 1;
            }
        }
    }
    println!("wits {} base {} classes {:?}", u["wits"].as_array().unwrap().len(), u["wits"][base]["n"], counts);
    let s = &u["segs"][0];
    let names: Vec<String> = u["wits"].as_array().unwrap().iter().map(|w| w["n"].as_str().unwrap().to_string()).collect();
    for (j, n) in names.iter().enumerate().take(10) {
        let line: Vec<String> = s["r"].as_array().unwrap().iter().zip(s["c"].as_array().unwrap()).take(40)
            .map(|(r, c)| match (r[j].as_str(), c[j].as_u64().unwrap()) { (None, _) => "·".into(), (Some(""), 0) => "".into(), (Some(""), k) => format!("[{k}∅]"), (Some(w), 0) => w.into(), (Some(w), k) => format!("[{k}{w}]") })
            .filter(|x: &String| !x.is_empty()).collect();
        println!("{n}: {}", line.join(" "));
    }
    Ok(())
}
fn tempfile_dir() -> std::path::PathBuf { let d = std::env::temp_dir().join("garsinan-probe"); let _ = std::fs::create_dir_all(&d); d }
