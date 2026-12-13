//! Development server: the same engine and commands as the desktop app, over HTTP,
//! so the user interface can be tested in an ordinary browser.
//!   devserver <data-dir> <ui-dir> [port]

use std::io::{Read, Seek, SeekFrom};
use tiny_http::{Header, Method, Response, Server, StatusCode};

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
    let srv = Server::http(format!("127.0.0.1:{port}")).expect("server");
    eprintln!("devserver on http://127.0.0.1:{port}");
    // several requests at once, as in the program (a slow call never holds up the page's own files)
    std::thread::scope(|sc| {
        for _ in 0..8 {
            sc.spawn(|| serve(&srv, &eng, &ui));
        }
    });
}

fn serve(srv: &Server, eng: &std::sync::Arc<okcore::Engine>, ui: &str) {
    for mut req in srv.incoming_requests() {
        let url = req.url().to_string();
        let (path, query) = url.split_once('?').unwrap_or((&url, ""));
        if req.method() == &Method::Post && path.starts_with("/api/") {
            let cmd = &path[5..];
            let mut body = String::new();
            let _ = req.as_reader().read_to_string(&mut body);
            let args: serde_json::Value = serde_json::from_str(&body).unwrap_or(serde_json::Value::Null);
            let (code, out) = match okcore::api::call(eng, cmd, &args) {
                Ok(v) => (200, v.to_string()),
                Err(e) => (500, serde_json::json!({ "error": format!("{e:#}") }).to_string()),
            };
            let _ = req.respond(Response::from_string(out).with_status_code(code).with_header(Header::from_bytes("Content-Type", "application/json; charset=utf-8").unwrap()));
            continue;
        }
        if path == "/file" {
            let p = query.split('&').find_map(|kv| kv.strip_prefix("path=")).map(|v| pct_decode(v)).unwrap_or_default();
            let range = req.headers().iter().find(|h| h.field.equiv("Range")).map(|h| h.value.as_str().to_string());
            let _ = req.respond(file_response(&p, range));
            continue;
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
                    "ico" => "image/x-icon",
                    "wasm" => "application/wasm",
                    "json" => "application/json",
                    _ => "application/octet-stream",
                };
                let _ = req.respond(Response::from_data(b).with_header(Header::from_bytes("Content-Type", ct).unwrap()));
            }
            Err(_) => {
                let _ = req.respond(Response::from_string("not found").with_status_code(404));
            }
        }
    }
}

fn file_response(p: &str, range: Option<String>) -> Response<std::io::Cursor<Vec<u8>>> {
    let Ok(mut f) = std::fs::File::open(p) else { return Response::from_data(vec![]).with_status_code(404) };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    let accept = Header::from_bytes("Accept-Ranges", "bytes").unwrap();
    if let Some(r) = range.and_then(|r| r.strip_prefix("bytes=").map(|s| s.to_string())) {
        let (a, b) = r.split_once('-').unwrap_or((&r, ""));
        let start: u64 = a.parse().unwrap_or(0);
        let end: u64 = b.parse().unwrap_or(len.saturating_sub(1)).min(len.saturating_sub(1));
        let mut buf = vec![0u8; (end + 1 - start) as usize];
        let _ = f.seek(SeekFrom::Start(start));
        let _ = f.read_exact(&mut buf);
        return Response::from_data(buf)
            .with_status_code(StatusCode(206))
            .with_header(accept)
            .with_header(Header::from_bytes("Content-Range", format!("bytes {start}-{end}/{len}")).unwrap());
    }
    let mut buf = Vec::new();
    let _ = f.read_to_end(&mut buf);
    Response::from_data(buf).with_header(accept)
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
