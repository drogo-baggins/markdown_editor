//! Persistent editor configuration.
//!
//! Settings are stored as a single JSON document under the per-user app data
//! directory (`$APPDATA/com.zcode.markdown-editor/settings.json`). The shape of
//! the document mirrors what the frontend settings panel edits, so changes can
//! flow in both directions through [`load_settings`] / [`save_settings`].

use serde::{Deserialize, Serialize};
use std::{fs, io};
use tauri::{AppHandle, Manager};

/// The whole settings document. Fields are optional and default-valued so that
/// a missing or partial file on disk never breaks startup.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    /// `"light"`, `"dark"` or `"system"`.
    #[serde(default = "default_theme")]
    pub theme: String,
    /// Editor mode last used: `"wysiwyg"`, `"source"`, `"preview"` or `"split"`.
    #[serde(default = "default_mode")]
    pub mode: String,
    /// Editor font size in pixels.
    #[serde(default = "default_font_size")]
    pub font_size: u32,
    /// Enable autosave to the last opened file.
    #[serde(default = "default_autosave")]
    pub autosave: bool,
    /// Autosave interval in milliseconds.
    #[serde(default = "default_autosave_interval")]
    pub autosave_interval: u64,
    /// Enable spell checking in the WYSIWYG editor.
    #[serde(default)]
    pub spellcheck: bool,
    /// Show line numbers in source mode.
    #[serde(default = "default_show_line_numbers")]
    pub show_line_numbers: bool,
    /// Mermaid セキュリティレベル: "strict"（安全・既定）または "loose"。
    /// strict は HTML ラベル・クリックハンドラを無効化し、loose は許可する。
    #[serde(default = "default_mermaid_security")]
    pub mermaid_security: String,
    /// Recently opened file paths (most recent first).
    #[serde(default)]
    pub recent_files: Vec<String>,
}

fn default_theme() -> String {
    "system".to_string()
}
fn default_mode() -> String {
    "wysiwyg".to_string()
}
fn default_font_size() -> u32 {
    16
}
fn default_autosave() -> bool {
    true
}
fn default_autosave_interval() -> u64 {
    1500
}
fn default_show_line_numbers() -> bool {
    true
}
fn default_mermaid_security() -> String {
    "strict".to_string()
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            theme: default_theme(),
            mode: default_mode(),
            font_size: default_font_size(),
            autosave: default_autosave(),
            autosave_interval: default_autosave_interval(),
            spellcheck: false,
            show_line_numbers: default_show_line_numbers(),
            mermaid_security: default_mermaid_security(),
            recent_files: Vec::new(),
        }
    }
}

/// Resolve the absolute path to the settings file.
fn settings_path(app: &AppHandle) -> io::Result<std::path::PathBuf> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| io::Error::new(io::ErrorKind::Other, e.to_string()))?;
    Ok(dir.join("settings.json"))
}

/// Load settings from disk, falling back to defaults when the file is missing
/// or unreadable. This must never hard-fail so the app always boots.
#[tauri::command]
pub fn load_settings(app: AppHandle) -> Settings {
    let path = match settings_path(&app) {
        Ok(p) => p,
        Err(_) => return Settings::default(),
    };
    match fs::read_to_string(&path) {
        Ok(contents) => serde_json::from_str(&contents).unwrap_or_default(),
        Err(_) => Settings::default(),
    }
}

/// Persist settings to disk. Creates the config directory if needed.
/// Returns an error message string on failure so the frontend can surface it.
#[tauri::command]
pub fn save_settings(app: AppHandle, settings: Settings) -> Result<(), String> {
    let path = settings_path(&app).map_err(|e| e.to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let contents = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    fs::write(&path, contents).map_err(|e| e.to_string())
}
