//! Tauri v2 shell. The Rust core owns what the webview must not do itself:
//! OS keychain storage for BYOK keys (`keychain`), a CORS-free HTTP
//! path to provider APIs (`http`), and export file saving
//! (`save_export`, since Android WebView ignores blob-anchor
//! downloads). Everything else stays in the portable TS frontend
//! behind `apps/web/src/platform/`; desktop-only APIs live only behind
//! that port. Sandboxed sidecars (Python/ffmpeg) and the updater are
//! still future work.
//!
//! Capabilities stay default-deny (`capabilities/default.json` grants
//! only `core:default`): these app commands are registered here, not
//! provided by a plugin, so no plugin permission is needed for them,
//! and each command validates its own inputs (URL policy, header and
//! size caps, keychain id rules).

mod config;
mod http;
mod keychain;
mod save_export;
mod url_policy;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_deep_link::init())
        .invoke_handler(tauri::generate_handler![
            keychain::keychain_set,
            keychain::keychain_get,
            keychain::keychain_delete,
            http::http_request,
            save_export::save_export_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Manimize");
}
