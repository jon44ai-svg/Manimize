//! `save_export_file`: write an export (logs, project JSON, GIF/MP4/
//! PNG/WebM, manifest) to a user-visible file and return its path.
//!
//! Why a hand-rolled command instead of tauri-plugin-dialog + fs:
//! the dialog plugin's Android SAF flow returns content URIs and
//! needs plugin permissions/capabilities on both platforms, while
//! this command keeps the existing default-deny capability set (app
//! commands need no plugin permission) and one code path everywhere.
//! Trade-off, documented in docs/ANDROID.md: no save-as picker, and
//! on Android scoped storage may reject the public Download dir, in
//! which case we fall back to app storage and return that path so
//! the UI can show exactly where the file landed. Never silent.

use std::fs::OpenOptions;
use std::io::Write;
use std::path::{Path, PathBuf};

use base64::Engine;
use tauri::Manager;

use crate::config::{
    MAX_EXPORT_FILENAME_CHARS, MAX_EXPORT_FILE_BYTES, MAX_EXPORT_MIME_CHARS,
    MAX_SAVE_FILENAME_ATTEMPTS,
};
#[cfg(target_os = "android")]
use crate::config::ANDROID_PUBLIC_DOWNLOAD_DIR;

/// Strip path separators, control chars, and leading dots; cap length
/// keeping the extension. Mirrors `sanitizeFilename` in
/// `apps/web/src/platform/saveFile.ts` (defense in depth: the webview
/// is not trusted to have sanitized).
fn sanitize_filename(filename: &str) -> String {
    let cleaned: String = filename
        .chars()
        .map(|ch| match ch {
            '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            ch if ch.is_control() => '\0',
            ch => ch,
        })
        .filter(|ch| *ch != '\0')
        .collect();
    let trimmed = cleaned.trim_start_matches('.').trim();
    let fallback = if trimmed.is_empty() {
        "manimize-export"
    } else {
        trimmed
    };
    if fallback.chars().count() <= MAX_EXPORT_FILENAME_CHARS {
        return fallback.to_string();
    }
    let extension = match fallback.rfind('.') {
        Some(dot) if dot > 0 => &fallback[dot..],
        _ => "",
    };
    let stem_chars = MAX_EXPORT_FILENAME_CHARS - extension.chars().count();
    let stem: String = fallback.chars().take(stem_chars).collect();
    format!("{stem}{extension}")
}

/// `name.ext`, then `name (1).ext`, `name (2).ext`, … for attempt ≥ 1.
fn filename_for_attempt(filename: &str, attempt: usize) -> String {
    if attempt == 0 {
        return filename.to_string();
    }
    match filename.rfind('.') {
        Some(dot) if dot > 0 => {
            format!("{} ({attempt}){}", &filename[..dot], &filename[dot..])
        }
        _ => format!("{filename} ({attempt})"),
    }
}

/// Candidate directories, most user-visible first.
fn candidate_dirs(app: &tauri::AppHandle) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Ok(download) = app.path().download_dir() {
        dirs.push(download);
    }
    #[cfg(target_os = "android")]
    dirs.push(PathBuf::from(ANDROID_PUBLIC_DOWNLOAD_DIR));
    if let Ok(data) = app.path().app_data_dir() {
        dirs.push(data.join("Downloads"));
    }
    dirs
}

/// Write `bytes` under `dir` without overwriting an existing file.
fn write_new_file(dir: &Path, filename: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    std::fs::create_dir_all(dir).map_err(|error| format!("cannot create {}: {error}", dir.display()))?;
    for attempt in 0..MAX_SAVE_FILENAME_ATTEMPTS {
        let path = dir.join(filename_for_attempt(filename, attempt));
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                file.write_all(bytes)
                    .map_err(|error| format!("cannot write {}: {error}", path.display()))?;
                return Ok(path);
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(format!("cannot write {}: {error}", path.display())),
        }
    }
    Err(format!(
        "too many existing files named {filename} in {}",
        dir.display()
    ))
}

/// Save one export. `mime_type` is validated but not needed for a
/// plain file write; it stays in the contract for a future
/// MediaStore/SAF implementation. Returns the saved path.
#[tauri::command]
pub fn save_export_file(
    app: tauri::AppHandle,
    filename: String,
    mime_type: String,
    base64_data: String,
) -> Result<String, String> {
    if mime_type.chars().count() > MAX_EXPORT_MIME_CHARS
        || !mime_type
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || "/.+-_".contains(ch))
    {
        return Err("invalid mime type".to_string());
    }
    // Reject oversize before decoding: base64 expands bytes by 4/3.
    if base64_data.len() > MAX_EXPORT_FILE_BYTES / 3 * 4 + 4 {
        return Err(format!(
            "file exceeds the {} MB save limit",
            MAX_EXPORT_FILE_BYTES / (1024 * 1024)
        ));
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_data.as_bytes())
        .map_err(|_| "export data is not valid base64".to_string())?;
    if bytes.len() > MAX_EXPORT_FILE_BYTES {
        return Err(format!(
            "file exceeds the {} MB save limit",
            MAX_EXPORT_FILE_BYTES / (1024 * 1024)
        ));
    }
    let filename = sanitize_filename(&filename);
    let dirs = candidate_dirs(&app);
    if dirs.is_empty() {
        return Err("no writable download directory found".to_string());
    }
    let mut last_error = String::new();
    for dir in &dirs {
        match write_new_file(dir, &filename, &bytes) {
            Ok(path) => return Ok(path.display().to_string()),
            Err(error) => last_error = error,
        }
    }
    Err(last_error)
}

#[cfg(test)]
mod tests {
    use super::{filename_for_attempt, sanitize_filename};

    #[test]
    fn sanitize_strips_paths_and_leading_dots() {
        assert_eq!(sanitize_filename("../../etc/passwd"), "-..-etc-passwd");
        assert_eq!(sanitize_filename("..hidden.json"), "hidden.json");
        assert_eq!(sanitize_filename(""), "manimize-export");
        assert_eq!(sanitize_filename("a/b\\c:d.json"), "a-b-c-d.json");
    }

    #[test]
    fn attempts_suffix_before_extension() {
        assert_eq!(filename_for_attempt("logs.json", 0), "logs.json");
        assert_eq!(filename_for_attempt("logs.json", 2), "logs (2).json");
        assert_eq!(filename_for_attempt("README", 1), "README (1)");
    }
}
