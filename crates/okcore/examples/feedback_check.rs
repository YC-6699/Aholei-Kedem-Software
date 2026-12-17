//! Sends one test report through the site's server, with a small picture (run by hand:
//! `cargo run -p okcore --example feedback_check`), to check the whole way end to end.
fn main() {
    let d = std::env::temp_dir().join("ok-feedback-check");
    let _ = std::fs::create_dir_all(&d);
    let png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    let r = okcore::feedback::send(&d, &serde_json::json!({ "kind": "other", "text": "בדיקת חיבור (אפשר לסגור)", "version": "test", "images": [png] })).unwrap();
    println!("{r}");
    assert_eq!(r["ok"], true, "sending failed");
}
