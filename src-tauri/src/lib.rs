//! Markdown Editor — Tauri 2 backend entry point.
//!
//! The desktop shell is bootstrapped here. Plugins (filesystem, dialogs) are
//! registered first, then every IPC command is wired up in a single
//! `generate_handler!` invocation (Tauri only allows one handler list).

mod commands;
mod config;
mod markdown;

use commands::file;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            // Markdown rendering
            markdown::render_markdown,
            // File IO
            file::read_text_file,
            file::write_text_file,
            file::export_html,
            // Settings
            config::load_settings,
            config::save_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
