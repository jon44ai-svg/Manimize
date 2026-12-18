# Manimize

manim + minimize + oxidize. Cross-platform app/website: chat with an LLM (BYOK API tokens) that writes Python or JSON rendering artifacts for physics/3D simulations and explanations of math, physics, and CS concepts — 3Blue1Brown style, interactive (orbit, parameter sliders), fast and reproducible by design (templates/classes + JSON scene IR + GPU + caching).

Status: **M0+M1 + paper POC landed** (2026-12-18) — monorepo, canonical scene IR, Canvas2D + Three.js renderers, 10 interactive templates + 10 research-paper visualization scenes (`/papers`), CI, benchmarks, e2e. `cargo check` passes for the Tauri shell (placeholder icons). Repo: https://github.com/jon44ai-svg/Manimize (public).
Start: [docs/PLAN.md](docs/PLAN.md) · [docs/DECISIONS.md](docs/DECISIONS.md) · [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) · [docs/BENCHMARKS.md](docs/BENCHMARKS.md)

## Layout

- `packages/ir` — canonical IR, two layers: authoring `Scene` (package root; versioned Zod schema, validator, SHA-256 identity — the saved/shared artifact) and sampled frame `SceneIR` (`@manimize/ir/frame`; concrete geometry renderers draw), plus the `sceneToFrame` adapter between them.
- `packages/renderer` — renderer port + adapters: Canvas2D (static-layer cache), Three.js (`@manimize/renderer/three`, WebGL2 baseline, drag-orbit), playback clock, fps meter, KaTeX helpers.
- `packages/templates` — the 10 M1 templates + 10 paper POC templates (`paper-*`, see [docs/PAPERS.md](docs/PAPERS.md)) as pure `(params, t) -> SceneIR`: function-plot, derivative-tangent, integral-area, vector-field, pendulum, projectile, wave-interference, sorting-bars, binary-search, matrix-transform-3d.
- `apps/web` — Vite + React 19 + TanStack Router; template gallery + scene stage (sliders, play/pause/seek, fps, KaTeX overlay). Same frontend as desktop.
- `apps/desktop` — Tauri v2 skeleton (not yet built natively; needs cargo + platform prerequisites, see its README).

## Web (dev)

Prerequisites: [bun](https://bun.sh) (version pinned in `package.json`) and Node 22+ (tooling/Playwright). No other services — the core path is local-first.

```sh
bun install --frozen-lockfile
bun run dev          # vite dev server (website = same frontend as the desktop webview)
```

Checks (same as CI, `.github/workflows/ci.yml`):

```sh
bun run check        # build packages + oxlint + oxfmt --check + strict typecheck
bun run test         # vitest (113 tests)
bun run build        # production build -> dist/
bun run e2e          # playwright (gallery + every template route + slider; SCREENSHOT_DIR=... for captures)
bun run bench        # headless template frame times vs the 16.7ms budget (docs/BENCHMARKS.md)
bun run preview      # serve the production build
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

## Docs

- [PLAN](docs/PLAN.md) — architecture (ports/adapters) + milestones M0–M6
- [REQUIREMENTS](docs/REQUIREMENTS.md) / [DECISIONS](docs/DECISIONS.md) — timestamped, append-only
- [BENCHMARKS](docs/BENCHMARKS.md) — measured frame times
- [PAPERS](docs/PAPERS.md) — POC paper manifest, selection rationale, Riemann status research
- [RESEARCH](docs/RESEARCH.md) · [OPTIMIZATION](docs/OPTIMIZATION.md) · [CROSS-PLATFORM](docs/CROSS-PLATFORM.md) · [SANDBOXING](docs/SANDBOXING.md) · [SUBAGENTS](docs/SUBAGENTS.md)
