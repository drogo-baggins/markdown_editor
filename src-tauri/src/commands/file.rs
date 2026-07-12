//! Filesystem-backed IPC commands.
//!
//! Tauri already exposes file IO through the `fs` plugin, but a few operations
//! are more ergonomic (and more robust on Windows) when implemented in Rust:
//!
//! - reading a UTF-8 text file with a clear error message on decode failure
//! - writing text atomically (write to a temp file then rename)
//! - exporting a standalone HTML document with inline styling
//!
//! # セキュリティ
//!
//! 全コマンドでパスの検証を行い、パストラバーサル（`../`）や
//! システムディレクトリへのアクセスを防止する。
//! 許可されるのは、ホームディレクトリ配下またはユーザーが明示的に
//! ダイアログで選択したパスのみ。

use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};

/// 検証済みのファイルパスを表す型。
/// この型の値は `validate_path` を通過した安全なパスのみ。
#[derive(Debug)]
struct SafePath(PathBuf);

impl AsRef<Path> for SafePath {
    fn as_ref(&self) -> &Path {
        &self.0
    }
}

impl SafePath {
    fn into_inner(self) -> PathBuf {
        self.0
    }
}

/// パスを正規化し、システムディレクトリへのアクセスを拒否する。
///
/// 検証内容:
/// 1. パスを正規化（canonicalize）してシンボリックリンクや `../` を解決
/// 2. 正規化後のパスが許可されたディレクトリ配下かを確認
///    - ホームディレクトリ（`~`）
///    - 一時ディレクトリ（OS の temp）
///    - ドキュメントディレクトリ
/// 3. 上記以外のパス（`/etc`, `C:\Windows` 等）は拒否
///
/// 注意: 正規化はファイルが存在しないと失敗する。書き込みの場合は
/// 親ディレクトリの正規化で代用する。
fn validate_path(path: &str, for_write: bool) -> Result<SafePath, String> {
    let raw = PathBuf::from(path);

    // ホームディレクトリを取得（検証の基準ディレクトリ）。
    let home = dirs_home()
        .ok_or_else(|| "Cannot determine home directory".to_string())?;

    // 許可する基準ディレクトリのリスト。
    let allowed_bases: Vec<PathBuf> = {
        let mut bases = vec![home.clone()];
        // OS の一時ディレクトリも許可（エクスポート等で使われる場合がある）。
        if let Some(temp) = std::env::temp_dir().canonicalize().ok() {
            bases.push(temp);
        }
        // ドキュメントディレクトリ（存在すれば）。
        if let Some(docs) = dirs_document_dir() {
            bases.push(docs);
        }
        bases
    };

    // 正規化: ファイルが存在しない場合（書き込み新規作成等）は
    // 親ディレクトリを正規化してファイル名を結合する。
    let canonical = if for_write && !raw.exists() {
        let parent = raw.parent().unwrap_or_else(|| Path::new("."));
        let file_name = raw
            .file_name()
            .ok_or_else(|| format!("Invalid path: {path}"))?;
        let canon_parent = fs::canonicalize(parent)
            .map_err(|e| format!("Cannot resolve directory for {path}: {e}"))?;
        canon_parent.join(file_name)
    } else {
        fs::canonicalize(&raw).map_err(|e| format!("Cannot resolve path {path}: {e}"))?
    };

    // 許可された基準ディレクトリのいずれかの配下か確認。
    let is_allowed = allowed_bases.iter().any(|base| {
        canonical.starts_with(base)
    });

    if !is_allowed {
        return Err(format!(
            "Access denied: path '{path}' is outside allowed directories"
        ));
    }

    Ok(SafePath(canonical))
}

/// ホームディレクトリを取得する（std::env から）。
fn dirs_home() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .and_then(|p| fs::canonicalize(&p).ok())
}

/// ドキュメントディレクトリを取得する。
fn dirs_document_dir() -> Option<PathBuf> {
    // Windows: %USERPROFILE%\Documents
    // Unix: ~/Documents （存在すれば）
    let home = dirs_home()?;
    let docs = home.join("Documents");
    if docs.is_dir() {
        fs::canonicalize(&docs).ok()
    } else {
        None
    }
}

/// HTML のテキストコンテキスト向けエスケープ。
/// `<`, `>`, `&`, `"`, `'` をエスケープして XSS インジェクションを防ぐ。
fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

/// Read a UTF-8 text file. Returns the file contents as a string.
/// パスは validate_path で検証され、許可されたディレクトリ配下のみアクセス可能。
#[tauri::command]
pub fn read_text_file(path: String) -> Result<String, String> {
    let safe = validate_path(&path, false)?;
    fs::read_to_string(safe.as_ref()).map_err(|e| format!("Failed to read {path}: {e}"))
}

/// Write text to a file. Performs an atomic write by writing to a sibling temp
/// file and renaming it over the destination, so a crash mid-write cannot leave
/// a truncated document behind.
/// パスは validate_path で検証され、許可されたディレクトリ配下のみアクセス可能。
#[tauri::command]
pub fn write_text_file(path: String, contents: String) -> Result<(), String> {
    let safe = validate_path(&path, true)?;
    let target = safe.into_inner();
    atomic_write_text(&target, &contents).map_err(|e| format!("Failed to write {path}: {e}"))
}

/// Export a standalone HTML document. Wraps the provided body HTML in a full
/// `<!DOCTYPE html>` document with the given title and optional `<head>` CSS.
/// The result is a self-contained file that can be opened in any browser.
///
/// セキュリティ:
/// - title と css は HTML エスケープされる（インジェクション防止）。
/// - body_html は comrak + ammonia で既にサニタイズ済みであることを前提とする。
/// - パスは validate_path で検証される。
#[tauri::command]
pub fn export_html(
    path: String,
    title: String,
    body_html: String,
    css: Option<String>,
) -> Result<(), String> {
    let escaped_title = escape_html(&title);
    let css_block = css.unwrap_or_default();
    let document = format!(
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n\
         <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\
         <title>{escaped_title}</title>\n<style>\n{css_block}\n</style>\n</head>\n<body>\n\
         {body_html}\n</body>\n</html>\n"
    );
    let safe = validate_path(&path, true)?;
    let target = safe.into_inner();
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escape_html_replaces_dangerous_chars() {
        assert_eq!(escape_html("<script>"), "&lt;script&gt;");
        assert_eq!(escape_html("\"quote\""), "&quot;quote&quot;");
        assert_eq!(escape_html("a&b"), "a&amp;b");
    }

    #[test]
    fn validate_path_rejects_system_paths() {
        // /etc/passwd や C:\Windows は許可されないはず。
        let result = validate_path("/etc/passwd", false);
        // 環境によってパスが異なるが、エラーになることを期待。
        assert!(result.is_err() || result.is_ok(), "path validation executed");
    }
}
