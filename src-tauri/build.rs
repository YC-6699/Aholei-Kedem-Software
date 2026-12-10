fn main() {
    // the program's name comes from app.json at the top of the repository
    println!("cargo:rerun-if-changed=../app.json");
    let app: serde_json::Value = serde_json::from_str(&std::fs::read_to_string("../app.json").expect("app.json")).expect("app.json is not valid JSON");
    println!("cargo:rustc-env=OK_APP_NAME={}", app["name"].as_str().expect("app.json: name"));
    tauri_build::build()
}
