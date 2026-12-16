//! "כתבו לנו": the users' feedback, sent from the program.
//!
//! A report becomes an issue in the program's private feedback repository (`app.json` →
//! `feedbackRepo`), with its screenshots saved beside it in the same repository (`shots/`). The
//! key that may write there is put into the program only when a release is built (the secret
//! `FEEDBACK_TOKEN`, read by `build.rs`); it can do nothing but write in that one repository.
//! A report that cannot be sent now (no internet, a filter) waits in `<data>/feedback-outbox`
//! and is sent at the next start. The window also takes a picture of the program's window
//! (`screen_capture`, Windows only).

use anyhow::{anyhow, bail, Result};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const REPO: &str = env!("OK_FEEDBACK_REPO");
const KEY_X: &str = env!("OK_FEEDBACK_KEY");

/// The key, as `build.rs` hid it (each byte xor'ed), so it is not lying in the program as plain text.
fn token() -> Option<String> {
    if KEY_X.is_empty() { return None; }
    let b: Vec<u8> = (0..KEY_X.len() / 2).filter_map(|i| u8::from_str_radix(&KEY_X[i * 2..i * 2 + 2], 16).ok())
        .enumerate().map(|(i, c)| c ^ (0x5a ^ (i as u8).wrapping_mul(31))).collect();
    String::from_utf8(b).ok().filter(|t| !t.is_empty())
}

/// Whether this copy of the program can send (a release build has the key).
pub fn ready() -> Value {
    json!({ "ready": token().is_some() && !REPO.is_empty() })
}

fn outbox(data: &Path) -> PathBuf { data.join("feedback-outbox") }

fn now_ms() -> u128 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0) }

/// `{kind, text, email?, version?, info?, images?: [base64 png]}`: sends it, or keeps it to send later.
pub fn send(data: &Path, a: &Value) -> Result<Value> {
    let text = a.get("text").and_then(|v| v.as_str()).unwrap_or("").trim();
    if text.is_empty() { bail!("לא נכתב דבר"); }
    if text.len() > 60_000 { bail!("ההודעה ארוכה מדי"); }
    let imgs = a.get("images").and_then(|v| v.as_array()).map(|v| v.len()).unwrap_or(0);
    if imgs > 5 { bail!("אפשר לצרף עד 5 תמונות"); }
    let mut rep = a.clone();
    rep["at"] = json!(now_ms() as u64);
    match post(&rep) {
        Ok(n) => Ok(json!({ "ok": true, "number": n })),
        Err(e) => {
            // kept, and sent at the next start
            let dir = outbox(data);
            std::fs::create_dir_all(&dir)?;
            let f = dir.join(format!("{}.json", now_ms()));
            std::fs::write(&f, serde_json::to_vec(&rep)?)?;
            Ok(json!({ "ok": false, "queued": true, "error": e.to_string() }))
        }
    }
}

/// Sends the reports that waited (called once after the start, in the background).
pub fn flush(data: &Path) -> Result<Value> {
    let dir = outbox(data);
    let mut sent = 0;
    let mut left = 0;
    if let Ok(rd) = std::fs::read_dir(&dir) {
        let mut files: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
        files.sort();
        for f in files {
            let Ok(rep) = std::fs::read(&f).map_err(anyhow::Error::from).and_then(|b| Ok(serde_json::from_slice::<Value>(&b)?)) else { let _ = std::fs::remove_file(&f); continue; };
            match post(&rep) {
                Ok(_) => { let _ = std::fs::remove_file(&f); sent += 1; }
                Err(_) => { left += 1; break; }
            }
        }
    }
    Ok(json!({ "sent": sent, "left": left }))
}

/// How many reports wait to be sent.
pub fn pending(data: &Path) -> Value {
    let n = std::fs::read_dir(outbox(data)).map(|rd| rd.flatten().filter(|e| e.path().extension().is_some_and(|x| x == "json")).count()).unwrap_or(0);
    json!({ "pending": n })
}

fn api(method: &str, path: &str, body: &Value) -> Result<Value> {
    match api1(REPO, method, path, body) {
        // the repository was renamed (app.json → repoMoves)
        Err(e) if e.to_string().contains("404") => match crate::packget::moved(&format!("/{REPO}/")) {
            Some(r) => api1(r.trim_matches('/'), method, path, body),
            None => Err(e),
        },
        r => r,
    }
}

fn api1(repo: &str, method: &str, path: &str, body: &Value) -> Result<Value> {
    let tok = token().ok_or_else(|| anyhow!("שליחת משוב אינה זמינה בעותק זה של התוכנה"))?;
    if repo.is_empty() { bail!("לא הוגדר לאן לשלוח משוב"); }
    let url = if path.is_empty() { format!("https://api.github.com/repos/{repo}") } else { format!("https://api.github.com/repos/{repo}/{path}") };
    let ag = crate::packget::agent();
    let auth = |r: ureq::RequestBuilder<ureq::typestate::WithoutBody>| r.header("Accept", "application/vnd.github+json").header("User-Agent", "ohalei-kedem-feedback")
        .header("Authorization", &format!("Bearer {tok}")).header("X-GitHub-Api-Version", "2022-11-28");
    let res = if method == "GET" {
        auth(ag.get(&url)).call()
    } else {
        let req = if method == "PUT" { ag.put(&url) } else { ag.post(&url) };
        req.header("Accept", "application/vnd.github+json").header("User-Agent", "ohalei-kedem-feedback")
        .header("Authorization", &format!("Bearer {tok}")).header("X-GitHub-Api-Version", "2022-11-28")
        .header("Content-Type", "application/json").send(serde_json::to_vec(body)?.as_slice())
    }.map_err(|e| anyhow!("אין חיבור לאינטרנט, או שהשרת לא ענה ({e})"))?;
    let st = res.status().as_u16();
    let mut res = res;
    let txt = res.body_mut().with_config().limit(4 * 1024 * 1024).read_to_string().unwrap_or_default();
    match st {
        200..=299 => Ok(serde_json::from_str(&txt).unwrap_or(Value::Null)),
        401 | 403 => bail!("השרת סירב לקבל את ההודעה ({st})"),
        s => bail!("השרת החזיר שגיאה {s}"),
    }
}

fn post(rep: &Value) -> Result<u64> {
    let g = |k: &str| rep.get(k).and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    let at = rep.get("at").and_then(|v| v.as_u64()).unwrap_or(0);
    let kind = match g("kind").as_str() { "bug" => "תקלה", "idea" => "בקשת פונקציה", "typo" | "book" => "טעות בספר", _ => "משוב" };
    let text = g("text");
    let mut shots = Vec::new();
    if let Some(imgs) = rep.get("images").and_then(|v| v.as_array()) {
        for (i, im) in imgs.iter().enumerate() {
            let Some(b64) = im.as_str() else { continue };
            let b64 = b64.split_once("base64,").map(|x| x.1).unwrap_or(b64);
            let ext = if im.as_str().unwrap_or("").starts_with("data:image/jpeg") { "jpg" } else { "png" };
            let name = format!("shots/{at}-{}.{ext}", i + 1);
            let r = api("PUT", &format!("contents/{name}"), &json!({ "message": format!("צילום למשוב {at}"), "content": b64 }));
            match r {
                Ok(v) => {
                    let link = v.pointer("/content/html_url").and_then(|x| x.as_str()).map(|s| s.to_string())
                        .unwrap_or_else(|| format!("https://github.com/{REPO}/blob/main/{name}"));
                    shots.push(link);
                }
                // the same name was already sent by an earlier try of this report
                Err(e) if e.to_string().contains("422") => shots.push(format!("https://github.com/{REPO}/blob/main/{name}")),
                Err(e) => return Err(e),
            }
        }
    }
    let first: String = text.lines().next().unwrap_or("").chars().take(70).collect();
    let title = format!("[{kind}] {first}");
    let mut body = String::new();
    body.push_str(&text);
    body.push_str("\n\n---\n");
    let email = g("email");
    if !email.is_empty() { body.push_str(&format!("**מייל לבירור:** {email}\n\n")); }
    let ver = g("version");
    if !ver.is_empty() { body.push_str(&format!("**גרסה:** {ver}\n\n")); }
    let info = g("info");
    if !info.is_empty() { body.push_str(&format!("**פרטי המחשב:** {info}\n\n")); }
    for (i, s) in shots.iter().enumerate() {
        body.push_str(&format!("**צילום {}:**\n\n![צילום {}]({s}?raw=true)\n\n", i + 1, i + 1));
    }
    let v = api("POST", "issues", &json!({ "title": title, "body": body }))?;
    Ok(v.get("number").and_then(|n| n.as_u64()).unwrap_or(0))
}

/// Whether the key this copy was built with can write in the feedback repository (checked by the build).
pub fn check() -> Result<Value> {
    let v = api("GET", "", &Value::Null)?;
    Ok(json!({ "repo": v.get("full_name"), "private": v.get("private"), "push": v.pointer("/permissions/push") }))
}

/// base64 of bytes (for the picture shown in the window and sent to the server).
pub fn b64(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::with_capacity(data.len() * 4 / 3 + 4);
    for c in data.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        s.push(T[(n >> 18) as usize & 63] as char);
        s.push(T[(n >> 12) as usize & 63] as char);
        s.push(if c.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        s.push(if c.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    s
}

fn png(w: u32, h: u32, rgba: &[u8]) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut out, w, h);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        enc.set_compression(png::Compression::Fast);
        enc.write_header()?.write_image_data(rgba)?;
    }
    Ok(out)
}

/// Windows' own dictation (Win+H) into the box that has the focus: the button beside the text of
/// "כתבו לנו". Windows types the words itself, so nothing is recorded or sent by the program.
pub fn dictate() -> Result<Value> {
    keys_win_h()?;
    Ok(json!({ "ok": true }))
}

#[cfg(windows)]
fn keys_win_h() -> Result<()> {
    use windows::Win32::UI::Input::KeyboardAndMouse::*;
    let key = |vk: VIRTUAL_KEY, up: bool| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) }, ..Default::default() } },
    };
    let seq = [key(VK_LWIN, false), key(VK_H, false), key(VK_H, true), key(VK_LWIN, true)];
    let n = unsafe { SendInput(&seq, std::mem::size_of::<INPUT>() as i32) };
    if n as usize != seq.len() { bail!("לא ניתן לפתוח את ההכתבה של Windows"); }
    Ok(())
}

#[cfg(not(windows))]
fn keys_win_h() -> Result<()> { bail!("הכתבה קולית זמינה רק ב־Windows") }

/// A picture of the program's window (the window in front, which is the program's own when the
/// user presses the button): `{png: "data:image/png;base64,…", w, h}`.
pub fn capture() -> Result<Value> {
    let (w, h, rgba) = grab()?;
    let p = png(w, h, &rgba)?;
    Ok(json!({ "png": format!("data:image/png;base64,{}", b64(&p)), "w": w, "h": h }))
}

#[cfg(windows)]
fn grab() -> Result<(u32, u32, Vec<u8>)> {
    use windows::Win32::Foundation::RECT;
    use windows::Win32::Graphics::Gdi::*;
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowRect};
    unsafe {
        let hwnd = GetForegroundWindow();
        let mut r = RECT::default();
        GetWindowRect(hwnd, &mut r)?;
        // only the part on the screens
        let w = (r.right - r.left).max(1);
        let h = (r.bottom - r.top).max(1);
        if w > 16000 || h > 16000 { bail!("גודל חלון לא תקין"); }
        let sdc = GetDC(None);
        let mdc = CreateCompatibleDC(Some(sdc));
        let bmp = CreateCompatibleBitmap(sdc, w, h);
        let old = SelectObject(mdc, bmp.into());
        let ok = BitBlt(mdc, 0, 0, w, h, Some(sdc), r.left, r.top, SRCCOPY | CAPTUREBLT);
        let mut bi = BITMAPINFO::default();
        bi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
        bi.bmiHeader.biWidth = w;
        bi.bmiHeader.biHeight = -h; // top-down
        bi.bmiHeader.biPlanes = 1;
        bi.bmiHeader.biBitCount = 32;
        bi.bmiHeader.biCompression = BI_RGB.0;
        let mut buf = vec![0u8; (w * h * 4) as usize];
        let lines = GetDIBits(mdc, bmp, 0, h as u32, Some(buf.as_mut_ptr() as *mut _), &mut bi, DIB_RGB_COLORS);
        SelectObject(mdc, old);
        let _ = DeleteObject(bmp.into());
        let _ = DeleteDC(mdc);
        ReleaseDC(None, sdc);
        ok?;
        if lines == 0 { bail!("לא ניתן לצלם את החלון"); }
        for px in buf.chunks_exact_mut(4) { px.swap(0, 2); px[3] = 255; }
        Ok((w as u32, h as u32, buf))
    }
}

#[cfg(not(windows))]
fn grab() -> Result<(u32, u32, Vec<u8>)> {
    bail!("צילום החלון זמין רק ב-Windows")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn base64_matches() {
        assert_eq!(b64(b""), "");
        assert_eq!(b64(b"f"), "Zg==");
        assert_eq!(b64(b"fo"), "Zm8=");
        assert_eq!(b64(b"foo"), "Zm9v");
        assert_eq!(b64(b"foobar"), "Zm9vYmFy");
    }
    #[test]
    fn png_writes() {
        let p = png(2, 1, &[255, 0, 0, 255, 0, 255, 0, 255]).unwrap();
        assert_eq!(&p[1..4], b"PNG");
    }
    #[test]
    fn unsent_waits() {
        let d = tempfile::tempdir().unwrap();
        if token().is_some() { return; }
        let r = send(d.path(), &json!({ "kind": "bug", "text": "בדיקה" })).unwrap();
        assert_eq!(r["queued"], true);
        assert_eq!(pending(d.path())["pending"], 1);
        assert!(send(d.path(), &json!({ "text": "  " })).is_err());
    }
}
