//! Development server: the same engine and commands as the desktop app, over HTTP,
//! so the user interface can be tested in an ordinary browser.
//!   devserver <data-dir> <ui-dir> [port]

use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let data = args.get(1).cloned().unwrap_or_else(|| "devdata".into());
    let ui = args.get(2).cloned().unwrap_or_else(|| "ui/dist".into());
    let port = args.get(3).cloned().unwrap_or_else(|| "8790".into());
    let eng = okcore::Engine::open(std::path::Path::new(&data)).expect("engine");
    eng.restart_watcher();
    if !eng.settings().roots.is_empty() {
        eng.start_scan();
    }
    let srv = TcpListener::bind(format!("127.0.0.1:{port}")).expect("server");
    eprintln!("devserver on http://127.0.0.1:{port}");
    // one thread for each connection of the browser: every request is answered at once, as in the
    // program (a slow call never holds up the page's own files). (tiny_http's pool of connection
    // threads sometimes left a connection waiting for seconds, so a page never finished loading.)
    let ui = Arc::new(ui);
    for conn in srv.incoming().flatten() {
        let (eng, ui) = (eng.clone(), ui.clone());
        std::thread::spawn(move || {
            let _ = conn.set_nodelay(true);
            let _ = serve(conn, &eng, &ui);
        });
    }
}

struct Req {
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
}

struct Resp {
    code: u16,
    headers: Vec<(&'static str, String)>,
    body: Vec<u8>,
}

impl Resp {
    fn new(code: u16, ct: &str, body: Vec<u8>) -> Resp {
        Resp { code, headers: vec![("Content-Type", ct.to_string())], body }
    }
}

/// Reads one request of a kept-alive connection (None when the browser closed it).
fn read_req(r: &mut BufReader<TcpStream>) -> Option<Req> {
    let mut head = Vec::new();
    loop {
        let mut line = Vec::new();
        if r.read_until(b'\n', &mut line).ok()? == 0 {
            return None;
        }
        let blank = line == b"\r\n" || line == b"\n";
        head.extend_from_slice(&line);
        if blank && head.len() > 2 {
            break;
        }
        if blank {
            head.clear(); // an empty line between requests
        }
        if head.len() > 1 << 20 {
            return None;
        }
    }
    let mut hs = [httparse::EMPTY_HEADER; 64];
    let mut pr = httparse::Request::new(&mut hs);
    pr.parse(&head).ok()?;
    let method = pr.method?.to_string();
    let url = pr.path?.to_string();
    let headers: Vec<(String, String)> = pr.headers.iter().map(|h| (h.name.to_ascii_lowercase(), String::from_utf8_lossy(h.value).into_owned())).collect();
    let len: usize = headers.iter().find(|h| h.0 == "content-length").and_then(|h| h.1.trim().parse().ok()).unwrap_or(0);
    let mut body = vec![0u8; len];
    r.read_exact(&mut body).ok()?;
    Some(Req { method, url, headers, body })
}

fn serve(conn: TcpStream, eng: &Arc<okcore::Engine>, ui: &str) -> std::io::Result<()> {
    let mut w = conn.try_clone()?;
    let mut r = BufReader::new(conn);
    while let Some(req) = read_req(&mut r) {
        let close = req.headers.iter().any(|h| h.0 == "connection" && h.1.eq_ignore_ascii_case("close"));
        let resp = answer(&req, eng, ui);
        let reason = match resp.code { 200 => "OK", 206 => "Partial Content", 404 => "Not Found", _ => "Error" };
        let mut out = format!("HTTP/1.1 {} {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\n", resp.code, reason, resp.body.len());
        for (k, v) in &resp.headers {
            out.push_str(&format!("{k}: {v}\r\n"));
        }
        out.push_str(if close { "Connection: close\r\n\r\n" } else { "\r\n" });
        w.write_all(out.as_bytes())?;
        if req.method != "HEAD" {
            w.write_all(&resp.body)?;
        }
        w.flush()?;
        if close {
            break;
        }
    }
    Ok(())
}

fn answer(req: &Req, eng: &Arc<okcore::Engine>, ui: &str) -> Resp {
    let (path, query) = req.url.split_once('?').unwrap_or((&req.url, ""));
    if req.method == "POST" && path.starts_with("/api/") {
        let cmd = &path[5..];
        let args: serde_json::Value = serde_json::from_slice(&req.body).unwrap_or(serde_json::Value::Null);
        let (code, out) = match okcore::api::call(eng, cmd, &args) {
            Ok(v) => (200, v.to_string()),
            Err(e) => (500, serde_json::json!({ "error": format!("{e:#}") }).to_string()),
        };
        return Resp::new(code, "application/json; charset=utf-8", out.into_bytes());
    }
    if path == "/file" {
        let p = query.split('&').find_map(|kv| kv.strip_prefix("path=")).map(pct_decode).unwrap_or_default();
        let range = req.headers.iter().find(|h| h.0 == "range").map(|h| h.1.clone());
        return file_response(&p, range);
    }
    // static files of the user interface
    let rel = if path == "/" { "index.html" } else { path.trim_start_matches('/') };
    let fp = std::path::Path::new(ui).join(pct_decode(rel));
    match std::fs::read(&fp) {
        Ok(b) => {
            let ct = match fp.extension().and_then(|e| e.to_str()).unwrap_or("") {
                "html" => "text/html; charset=utf-8",
                "js" | "mjs" => "text/javascript",
                "css" => "text/css",
                "svg" => "image/svg+xml",
                "png" => "image/png",
                "webp" => "image/webp",
                "woff2" => "font/woff2",
                "ico" => "image/x-icon",
                "wasm" => "application/wasm",
                "json" => "application/json",
                _ => "application/octet-stream",
            };
            Resp::new(200, ct, b)
        }
        Err(_) => Resp::new(404, "text/plain", b"not found".to_vec()),
    }
}

fn file_response(p: &str, range: Option<String>) -> Resp {
    let Ok(mut f) = std::fs::File::open(p) else { return Resp::new(404, "application/octet-stream", vec![]) };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    if let Some(r) = range.and_then(|r| r.strip_prefix("bytes=").map(|s| s.to_string())) {
        let (a, b) = r.split_once('-').unwrap_or((&r, ""));
        let start: u64 = a.parse().unwrap_or(0).min(len);
        let end: u64 = b.parse().unwrap_or(len.saturating_sub(1)).min(len.saturating_sub(1));
        let mut buf = vec![0u8; (end + 1).saturating_sub(start) as usize];
        let _ = f.seek(SeekFrom::Start(start));
        let _ = f.read_exact(&mut buf);
        let mut resp = Resp::new(206, "application/octet-stream", buf);
        resp.headers.push(("Accept-Ranges", "bytes".into()));
        resp.headers.push(("Content-Range", format!("bytes {start}-{end}/{len}")));
        return resp;
    }
    let mut buf = Vec::new();
    let _ = f.read_to_end(&mut buf);
    let mut resp = Resp::new(200, "application/octet-stream", buf);
    resp.headers.push(("Accept-Ranges", "bytes".into()));
    resp
}

fn pct_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(if b[i] == b'+' { b' ' } else { b[i] });
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}
