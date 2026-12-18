# Research sprint (2026-12-18, ~2 min budget, 4 parallel subagents + clones)

## Why Manim is slow (verified)
- **ManimCE default = Cairo CPU rasterization**: every frame repainted from scratch; cost ∝ resolution × fps × path complexity. OpenGL renderer exists but optional/immature.
- **Python per-object/per-frame overhead**: each `play()` sampled into run_time×fps frames; per frame interpolate animations, run updaters, walk submobjects, lerp points/colors, build Cairo paths, hash state for cache. Many small mobjects/glyphs hurt before rasterization.
- **Encode serial with render**: partial movie file per `play()` (enables cache, adds encode/IO/concat overhead; static waits still encoded). Parallel encoders cut encode-heavy bench 56%.
- **TeX subprocesses**: LaTeX → dvisvgm → SVG → glyph Béziers per unique string (hash-cached after). Pango `Text` avoids it.
- **ManimGL (3b1b) is OpenGL/GPU** — Grant switched because Cairo was "painfully slow", esp. 3D — but still pays Python loop + TeX + ffmpeg readback/encode, and re-renders (cache mostly TeX/SVG). CE cache is coarse: one change invalidates segment + downstream.
Sources: docs.manim.community (config/cache, tex_mobject, installation FAQ), github.com/ManimCommunity/manim PR #4899 + v0.21.0, sparkles-docs manim research.

## Tauri / GPU
- Tauri v2: Rust core (OS, windows, state) + system webview UI, IPC `invoke()` gated by capabilities; TAO/WRY. Desktop mature; iOS/Android since 2.0 but plugin parity varies. Cost: webview drift (WebView2/WKWebView/WebKitGTK) → per-platform testing.
- Sidecars first-class (`bundle.externalBin`, shell plugin) — ffmpeg/Python ship per-OS/arch; we own signing/notarization + licenses. Updater plugin desktop, minisign-signed, GitHub Releases endpoint. Bundle ~8–15MB typical vs Electron >100MB (ffmpeg sidecar erodes this).
- GPU: **WebGPU/Three.js in webview = interactive renderer** (WebGL2 baseline: WebGPU in Tauri uneven — Win ✅, macOS/iOS 26+, Linux/WebKitGTK unreliable). **wgpu (Rust) = later headless export/batch renderer**, not v1 (embedding native surface in Tauri = platform hacks, duplicate scene graph). ffmpeg = encoder only, probe HW encoders, libx264 CRF for final line-art.
Sources: v2.tauri.app, gfx-rs/wgpu, three WebGPURenderer, ffmpeg.eu gpu-encoding.

## LLM codegen: JSON IR primary
- IR wins: deterministic, no code sandbox for core path, offline, diffable/shareable, sliders bind directly, streaming partial render, tractable validation/repair. Python wins expressiveness only → escape hatch/export.
- IR: versioned, closed node types (text/rect/circle/path/axes/plot/tex/image/group…), params[] (typed sliders), tracks/keyframes, restricted expression AST (allowlisted sin/clamp/lerp), scenes/captions.
- Generation: structured outputs (strict JSON schema from Zod), semantic validation (ids/refs/cycles/ranges/caps), render validation (sample frames), repair loop ≤2 with JSON Patch minimal diffs; edits = patches, never full regen. Streaming: meta→params→scenes→nodes→tracks, render complete nodes only.
- Prior art: Motion Canvas (timeline/signals, MIT), Remotion (pure function of frame; license threshold), manim-web (TS Manim port, Three.js+KaTeX, young), Observable Inputs (slider model), Shadertoy (uniforms+remix).

## Accounts / BYOK
- Magic link MVP: **Supabase Auth** `signInWithOtp` + 6-digit OTP in same email (deep-link failure-proof for app), custom SMTP for prod. Auth.js web-centric/maintenance mode; Lucia deprecated; Better Auth if self-host mandatory.
- BYOK: keys per-device, never synced/exported/logged; Tauri OS keychain; web: session-memory or WebCrypto-encrypted IndexedDB (honest UI copy); calls device→provider directly (no proxy); CSP connect-src allowlist; masked display, scoped keys advised.

## Sandboxing (summary; full: SANDBOXING.md)
Yes, sandbox. AST allowlists are not a boundary. Default local: Pyodide/WASM isolated worker if stack fits; native mode: bubblewrap (Linux) / App Sandbox-Seatbelt helper (macOS) / AppContainer+Job Object (Windows), fail closed. Hosted hostile: Firecracker microVM per run (gVisor next). Always: separate process, no keys/env, no network, ephemeral scratch, resource limits, kill tree.

## Clones (clones/, gitignored, reference only — respect licenses, no code copying without compliance)
| Clone | Upstream | License | Why |
|---|---|---|---|
| manim-community | ManimCommunity/manim | MIT | CE architecture, mobjects, cache, Cairo/OpenGL renderers |
| manimgl | 3b1b/manim | MIT | Grant's GPU/interactive design, quadratic Bézier |
| motion-canvas | motion-canvas/motion-canvas | MIT | TS timeline/signals/editor UX |
| tauri | tauri-apps/tauri | MIT/Apache-2.0 | app shell, sidecars, capabilities |
| wgpu | gfx-rs/wgpu | MIT/Apache-2.0 | future headless GPU export renderer |
| pyodide | pyodide/pyodide | MPL-2.0 | WASM Python sandbox option |
Not cloned (note): Remotion (license threshold), manim-web (young; revisit), wasmtime (revisit if WASM renderer).
