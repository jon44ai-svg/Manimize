/// No JS-facing plugin commands: the webview calls the app's own
/// `speech_*` Rust commands (src/speech.rs), which reach Kotlin via
/// `run_mobile_plugin`. The empty command list still generates the
/// permission scaffolding and registers the Android library project.
const COMMANDS: &[&str] = &[];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
