#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Manager;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

struct CoreServerState(Mutex<Option<Child>>);

#[tauri::command]
fn get_core_server_url() -> String {
    std::env::var("ALL_ACCESS_SERVER_URL").unwrap_or_else(|_| "http://127.0.0.1:4740".to_string())
}

fn is_server_listening(host_port: &str) -> bool {
    let Ok(addr) = host_port.parse::<SocketAddr>() else {
        return false;
    };
    TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok()
}

fn find_core_server_entry() -> Option<(PathBuf, PathBuf)> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(cwd) = std::env::current_dir() {
        let mut dir: Option<&Path> = Some(cwd.as_path());
        for _ in 0..5 {
            if let Some(d) = dir {
                candidates.push(d.join("apps").join("core-server"));
                candidates.push(d.join("core-server"));
                dir = d.parent();
            }
        }
    }

    if let Ok(exe) = std::env::current_exe() {
        let mut dir = exe.parent();
        for _ in 0..6 {
            if let Some(d) = dir {
                candidates.push(d.join("apps").join("core-server"));
                candidates.push(d.join("core-server"));
                candidates.push(d.join("resources").join("core-server"));
                candidates.push(d.join("Resources").join("core-server"));
                candidates.push(d.join("Resources").join("apps").join("core-server"));
                dir = d.parent();
            }
        }
    }

    for server_dir in candidates {
        let dist_entry = server_dir.join("dist").join("index.js");
        if dist_entry.is_file() {
            return Some((server_dir, dist_entry));
        }
    }
    None
}

fn resolve_node_binary() -> String {
    #[cfg(target_os = "macos")]
    {
        for candidate in [
            "/opt/homebrew/bin/node",
            "/usr/local/bin/node",
            "/usr/bin/node",
        ] {
            if Path::new(candidate).is_file() {
                return candidate.to_string();
            }
        }
    }
    "node".to_string()
}

fn spawn_core_server_if_needed(host_port: &str) -> Option<Child> {
    if is_server_listening(host_port) {
        return None;
    }

    let (server_dir, entry_js) = find_core_server_entry()?;
    let mut cmd = Command::new(resolve_node_binary());
    cmd.arg(&entry_js)
        .current_dir(&server_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(target_os = "macos")]
    {
        let existing_path = std::env::var("PATH").unwrap_or_default();
        cmd.env("PATH", format!("/opt/homebrew/bin:/usr/local/bin:{existing_path}"));
    }

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    cmd.spawn().ok()
}

fn shutdown_core_server(state: &CoreServerState) {
    if let Ok(mut guard) = state.0.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

fn main() {
    let app = tauri::Builder::default()
        .manage(CoreServerState(Mutex::new(None)))
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("All Access — Live Production & Show Control");
            }
            let server_url = get_core_server_url();
            let host_port = server_url
                .trim_start_matches("http://")
                .trim_start_matches("https://")
                .split('/')
                .next()
                .unwrap_or("127.0.0.1:4740")
                .to_string();

            if let Some(child) = spawn_core_server_if_needed(&host_port) {
                if let Ok(mut guard) = app.state::<CoreServerState>().0.lock() {
                    *guard = Some(child);
                }
            }

            #[cfg(not(debug_assertions))]
            {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    for _ in 0..40 {
                        if is_server_listening(&host_port) {
                            if let Some(window) = handle.get_webview_window("main") {
                                let _ = window.eval(&format!(
                                    "if (window.location.origin !== '{server_url}') window.location.replace('{server_url}');"
                                ));
                            }
                            break;
                        }
                        std::thread::sleep(Duration::from_millis(150));
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_core_server_url])
        .build(tauri::generate_context!())
        .expect("error while building All Access desktop shell");

    app.run(|app_handle, event| {
        if matches!(event, tauri::RunEvent::Exit | tauri::RunEvent::ExitRequested { .. }) {
            shutdown_core_server(&app_handle.state::<CoreServerState>());
        }
    });
}
