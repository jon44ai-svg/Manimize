# Manimize

manim + minimize + oxidize. Cross-platform app/website: chat with an LLM (BYOK API tokens) that writes Python or JSON rendering artifacts for physics/3D simulations and explanations of math, physics, and CS concepts — 3Blue1Brown style, interactive (orbit, parameter sliders), fast and reproducible by design (templates/classes + JSON scene IR + GPU + caching).

Status: **M0 scaffold in progress** (2026-12-18) — research + plans done, app skeleton landing in parallel streams. Repo: https://github.com/jon44ai-svg/Manimize (public).
Start: [docs/PLAN.md](docs/PLAN.md) · [docs/RESEARCH.md](docs/RESEARCH.md) · [docs/DECISIONS.md](docs/DECISIONS.md) · [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

> Draft run instructions (M0): script names below are the contract the scaffold stream implements in `package.json`; if a name differs there, fix it here in the same PR.

## Web (dev)

Prerequisites: [bun](https://bun.sh) (version pinned in `package.json`) and Node 22+ (tooling/Playwright). No other services — the core path is local-first.

```sh
bun install --frozen-lockfile
bun run dev          # vite dev server (website = same frontend as the desktop webview)
```

Checks (same as CI, `.github/workflows/ci.yml`):

```sh
bun run check        # typecheck (strict TS) + oxlint + oxfmt --check
bun run test         # vitest
bun run build        # production build -> dist/
bun run e2e          # playwright smoke (headless Chromium; bunx playwright install chromium once)
bun scripts/bench.ts # headless template frame-time benchmark (see below)
```

## Desktop (Tauri v2)

Same frontend in a Tauri v2 shell (Rust core: BYOK keychain, fs, sidecars, updater). Prerequisites per OS — canonical list at https://v2.tauri.app/ (Start → Prerequisites); summary:

- **All platforms:** Rust stable via [rustup](https://rustup.rs), plus the web prerequisites above.
- **Windows:** Microsoft C++ Build Tools (MSVC) and WebView2 runtime (preinstalled on current Windows; otherwise the Evergreen installer).
- **macOS:** Xcode Command Line Tools (`xcode-select --install`).
- **Linux (Debian/Ubuntu):** `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev` (package names vary by distro — check the Tauri prerequisites page).

```sh
bun run tauri dev    # desktop app with hot-reload frontend
bun run tauri build  # installers for the host OS/arch
```

WebGL2 is the rendering baseline everywhere; WebGPU is progressive enhancement (uneven across WebView2/WKWebView/WebKitGTK — see [docs/CROSS-PLATFORM.md](docs/CROSS-PLATFORM.md)).

## BYOK (later milestone)

Chat/LLM features arrive in M2 and are **bring-your-own-key**: you paste your own provider API key, it is stored only on your device (OS keychain in the desktop app; local-only storage in the browser), calls go device → provider directly, and keys are never synced, exported, or logged. No key is needed to run the app or the renderer locally. Accounts (magic email link, for sync/share of artifacts only) are likewise optional and later. See [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/SANDBOXING.md](docs/SANDBOXING.md).

## Benchmark

`bun scripts/bench.ts` measures headless template frame time (mean/p50/p95/p99/max, SHA-256 frame-state checksum for reproducibility) against the targets in [docs/OPTIMIZATION.md](docs/OPTIMIZATION.md): 60fps preview (16.7ms/frame), slider change <16ms, export ≥2× realtime. `--help` lists options; `--json` for machine-readable output.

## Docs

- [PLAN](docs/PLAN.md) — architecture (ports/adapters) + milestones M0–M6
- [REQUIREMENTS](docs/REQUIREMENTS.md) / [DECISIONS](docs/DECISIONS.md) — timestamped, append-only
- [RESEARCH](docs/RESEARCH.md) · [OPTIMIZATION](docs/OPTIMIZATION.md) · [CROSS-PLATFORM](docs/CROSS-PLATFORM.md) · [SANDBOXING](docs/SANDBOXING.md) · [SUBAGENTS](docs/SUBAGENTS.md)
