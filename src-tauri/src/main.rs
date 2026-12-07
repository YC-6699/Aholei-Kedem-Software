// אהלי קדם – חיפוש בקבצים: the Windows desktop app.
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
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
        .invoke_handler(tauri::generate_handler![call])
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
