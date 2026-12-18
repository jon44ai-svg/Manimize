# Cross-platform

- One TS frontend: website + Tauri v2 desktop (Windows WebView2, macOS WKWebView, Linux WebKitGTK); mobile Tauri later (plugin parity check), PWA meanwhile.
- WebGL2 baseline everywhere; WebGPU progressive enhancement (Win ✅, macOS/iOS 26+, Linux unreliable).
- Rust core: keychain (BYOK), fs/projects, ffmpeg+Python sidecar lifecycle, updater (minisign, GitHub Releases), export orchestration.
- Sidecars per OS/arch (target-triple), signing/notarization per platform; ffmpeg license choice documented.
- CI matrix Win/Mac/Linux: build, unit, Playwright (web), Tauri smoke; webview-drift visual tests per engine.
- Accounts: Supabase magic link + OTP code (app deep-link proof); artifacts sync, keys never sync.
- Offline: local-first artifacts (files/SQLite), account optional.
