/// Tauri v2 shell. Rust core will own: OS keychain (BYOK keys), filesystem,
/// sandboxed sidecars (Python/ffmpeg), updater. M0 is a skeleton only —
/// no commands exposed to the webview yet (default-deny).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Manimize");
}
