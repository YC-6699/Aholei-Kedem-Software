// The feedback window ("כתבו לנו") sends to the address named in app.json (`feedbackUrl`, the site's
// server, which alone holds the key of the feedback repository). No key is built into the program.
fn main() {
    println!("cargo:rerun-if-changed=../../app.json");
    let app: serde_json::Value = std::fs::read_to_string("../../app.json").ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    println!("cargo:rustc-env=OK_FEEDBACK_URL={}", app["feedbackUrl"].as_str().unwrap_or(""));
    // renamed repositories: "old=new;old=new"
    let moves = app["repoMoves"].as_object().map(|m| m.iter().filter_map(|(k, v)| v.as_str().map(|v| format!("{k}={v}"))).collect::<Vec<_>>().join(";")).unwrap_or_default();
    println!("cargo:rustc-env=OK_REPO_MOVES={moves}");
    // the Temple models and where each one's newest version is announced (the tool "מודל בית המקדש", mikdash.rs)
    println!("cargo:rustc-env=OK_MIKDASH_MODELS={}", serde_json::to_string(&app["mikdashModels"]).unwrap_or_default());
    // where the newest version of the readings' data is announced (the tool "הכי גרסינן", garsinan.rs)
    println!("cargo:rustc-env=OK_GARSINAN_MANIFEST={}", app["garsinanManifest"].as_str().unwrap_or(""));
}
