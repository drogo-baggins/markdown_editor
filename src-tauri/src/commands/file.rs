//! Filesystem-backed IPC commands.
//!
//! Tauri already exposes file IO through the `fs` plugin, but a few operations
//! are more ergonomic (and more robust on Windows) when implemented in Rust:
//!
//! - reading a UTF-8 text file with a clear error message on decode failure
//! - writing text atomically (write to a temp file then rename)
//! - exporting a standalone HTML document with inline styling

use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};

/// Read a UTF-8 text file. Returns the file contents as a string.
#[tauri::command]
pub fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("Failed to read {path}: {e}"))
}

/// Write text to a file. Performs an atomic write by writing to a sibling temp
/// file and renaming it over the destination, so a crash mid-write cannot leave
/// a truncated document behind.
#[tauri::command]
pub fn write_text_file(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    atomic_write_text(&target, &contents).map_err(|e| format!("Failed to write {path}: {e}"))
}

/// Export a standalone HTML document. Wraps the provided body HTML in a full
/// `<!DOCTYPE html>` document with the given title and optional `<head>` CSS.
/// The result is a self-contained file that can be opened in any browser.
#[tauri::command]
pub fn export_html(
    path: String,
    title: String,
    body_html: String,
    css: Option<String>,
) -> Result<(), String> {
    let css_block = css.unwrap_or_default();
    let document = format!(
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n\
         <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\
         <title>{title}</title>\n<style>\n{css_block}\n</style>\n</head>\n<body>\n\
         {body_html}\n</body>\n</html>\n"
    );
    let target = PathBuf::from(&path);
    atomic_write_text(&target, &document).map_err(|e| format!("Failed to export {path}: {e}"))
}

/// Write `contents` to `target` atomically by writing a temp file in the same
/// directory and renaming it into place. Falls back to a direct write when a
/// temp file cannot be created (e.g. read-only directory of a special file).
fn atomic_write_text(target: &Path, contents: &str) -> io::Result<()> {
    let parent = target.parent().unwrap_or_else(|| Path::new("."));
    // Ensure the directory exists for new files.
    if !parent.exists() {
        fs::create_dir_all(parent)?;
    }

    // Try the atomic path: write alongside the target then rename.
    let tmp = parent.join(format!(
        ".{}.tmp",
        target
            .file_name()
            .map(|f| f.to_string_lossy().into_owned())
            .unwrap_or_else(|| "scratch".to_string())
    ));
    match write_all_and_sync(&tmp, contents) {
        Ok(()) => match fs::rename(&tmp, target) {
            Ok(()) => Ok(()),
            // rename across volumes / some Windows cases fails; copy then remove.
            Err(_) => {
                fs::copy(&tmp, target).and_then(|_| fs::remove_file(&tmp))?;
                Ok(())
            }
        },
        // Fall back to a direct write if the temp file itself can't be created.
        Err(_) => write_all_and_sync(target, contents),
    }
}

fn write_all_and_sync(path: &Path, contents: &str) -> io::Result<()> {
    let mut file = fs::File::create(path)?;
    file.write_all(contents.as_bytes())?;
    file.sync_all()?;
    Ok(())
}
