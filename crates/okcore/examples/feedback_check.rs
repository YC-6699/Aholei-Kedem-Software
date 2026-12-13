//! Run by the build with the key (FEEDBACK_TOKEN): checks that the program can send feedback.
//! `--send` also sends a test report with a small picture.
fn main() {
    let r = okcore::feedback::check();
    println!("{r:?}");
    let v = r.expect("the feedback key does not reach the repository");
    assert_eq!(v["push"], true, "the feedback key cannot write in the repository");
    if std::env::args().any(|a| a == "--send") {
        let d = std::env::temp_dir().join("ok-feedback-check");
        let _ = std::fs::create_dir_all(&d);
        let png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
        let r = okcore::feedback::send(&d, &serde_json::json!({ "kind": "other", "text": "בדיקת חיבור מהבנייה (אפשר לסגור)", "version": "test", "images": [png] })).unwrap();
        println!("{r}");
        assert_eq!(r["ok"], true, "sending failed");
    }
}
