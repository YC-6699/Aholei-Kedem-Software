// אהלי קדם: the Windows desktop app (the reader, the file search and the updates).
// All the work is done by `okcore`; this file only connects it to the window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Arc;
use tauri::Manager;

struct AppState(Arc<okcore::Engine>);

/// Let the preview read files inside the chosen folders (and nothing else).
fn allow_roots(app: &tauri::AppHandle, eng: &okcore::Engine) {
    let scope = app.asset_protocol_scope();
    for r in eng.settings().roots {
        let _ = scope.allow_directory(&r.path, true);
    }
}

#[tauri::command(async)]
fn call(app: tauri::AppHandle, state: tauri::State<'_, AppState>, cmd: String, args: serde_json::Value) -> Result<serde_json::Value, String> {
    let eng = state.0.clone();
    let out = okcore::api::call(&eng, &cmd, &args).map_err(|e| format!("{e:#}"))?;
    if cmd == "save_settings" {
        allow_roots(&app, &eng);
    }
    Ok(out)
}

/// Part of a file, for the reader (large PDFs are read piece by piece, never whole).
#[tauri::command(async)]
fn read_bytes(state: tauri::State<'_, AppState>, path: String, start: u64, end: Option<u64>) -> Result<tauri::ipc::Response, String> {
    // only bytes are read here (no parsing, at most MAX_READ at a time), so this cannot close the program
    // and is not noted on the disk: the window reads many books in the background and every click waited for those notes
    let _ = &state;
    let end = end.filter(|&e| e > 0);
    okcore::fsx::read_range(&path, start, end).map(tauri::ipc::Response::new).map_err(|e| format!("{e:#}"))
}

/// The full-text search window (opened from the reader; one window only).
#[tauri::command]
async fn open_search(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("search") {
        let _ = w.unminimize();
        let _ = w.set_focus();
        return Ok(());
    }
    tauri::WebviewWindowBuilder::new(&app, "search", tauri::WebviewUrl::App("search.html".into()))
        .title(concat!(env!("OK_APP_NAME"), " – חיפוש בקבצים"))
        .inner_size(1300.0, 840.0)
        .min_inner_size(900.0, 560.0)
        .disable_drag_drop_handler()
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// A search result opened in the reader window.
#[tauri::command]
fn open_in_reader(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let w = app.get_webview_window("main").ok_or("חלון הקורא סגור")?;
    let arg = serde_json::to_string(&path).map_err(|e| e.to_string())?;
    w.eval(&format!("window.__deskOpenPath && window.__deskOpenPath({arg})")).map_err(|e| e.to_string())?;
    let _ = w.unminimize();
    let _ = w.set_focus();
    Ok(())
}

/// The version that is running, and whether a newer one was published.
/// (Only checks: nothing is downloaded until the user asks for it.)
#[tauri::command]
async fn update_check(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    use tauri_plugin_updater::UpdaterExt;
    let current = app.package_info().version.to_string();
    let found = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    Ok(match found {
        Some(u) => serde_json::json!({ "current": current, "version": u.version, "notes": u.body, "date": u.date.map(|d| d.to_string()) }),
        None => serde_json::json!({ "current": current, "version": null }),
    })
}

/// Downloads the new version (its signature is verified), installs it and starts the program again.
/// The reader window is told about the progress (window.__okUpdateProgress(done, total)).
#[tauri::command]
async fn update_install(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?.ok_or("אין גרסה חדשה")?;
    let mut done: u64 = 0;
    let a = app.clone();
    let b = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                done += chunk as u64;
                if let Some(w) = a.get_webview_window("main") {
                    let _ = w.eval(&format!("window.__okUpdateProgress && window.__okUpdateProgress({done},{})", total.unwrap_or(0)));
                }
            },
            // on Windows the installer closes the program itself, so this is the last moment to
            // close the index properly (and to note that this is not a crash)
            move || {
                if let Some(s) = b.try_state::<AppState>() {
                    s.0.shutdown();
                }
            },
        )
        .await
        .map_err(|e| e.to_string())?;
    // the index is closed properly before the new version starts
    if let Some(s) = app.try_state::<AppState>() {
        s.0.shutdown();
    }
    app.restart();
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let _ = std::fs::create_dir_all(&dir);
            okcore::guard::install_panic_log(&dir);
            let _ = okcore::guard::APP_VERSION.set(app.package_info().version.to_string());
            let eng = okcore::Engine::open(&dir).map_err(|e| e.to_string())?;
            eng.restart_watcher();
            if !eng.settings().roots.is_empty() {
                // only new or changed files are read again
                eng.start_scan();
            }
            allow_roots(app.handle(), &eng);
            app.manage(AppState(eng));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![call, read_bytes, open_search, open_in_reader, update_check, update_install])
        .build(tauri::generate_context!())
        .expect("error while starting the app")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(s) = app.try_state::<AppState>() {
                    s.0.shutdown();
                }
            }
        });
}
