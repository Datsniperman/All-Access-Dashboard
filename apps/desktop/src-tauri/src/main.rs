#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

#[tauri::command]
fn get_core_server_url() -> String {
    std::env::var("ALL_ACCESS_SERVER_URL").unwrap_or_else(|_| "http://127.0.0.1:4740".to_string())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("All Access — Live Production & Show Control");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_core_server_url])
        .run(tauri::generate_context!())
        .expect("error while running All Access Windows desktop shell");
}
