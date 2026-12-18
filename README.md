# Manimize

manim + minimize + oxidize. Cross-platform app/website: chat with an LLM (BYOK API tokens) that writes Python or JSON rendering artifacts for physics/3D simulations and explanations of math, physics, and CS concepts — 3Blue1Brown style, interactive (orbit, parameter sliders), fast and reproducible by design (templates/classes + JSON scene IR + GPU + caching).

Status: **M2 landed** (2026-12-19) — chat + BYOK over compatible LLM APIs (OpenAI-compatible, Anthropic-compatible, OpenAI Responses; verified preset registry + custom/local endpoints), optional Jev/System-One-compatible decision model at five decision points with deterministic fallbacks, structured scene IR + repair loop + JSON Patch edits, streaming partial render, mobile-first touch UI, GitHub Pages workflow, mock/eval harness. Earlier: M0+M1 + 10-paper POC (`/papers`). Repo: https://github.com/jon44ai-svg/Manimize (public). Try it: [docs/M2.md](docs/M2.md) (mock mode needs no key: `bun run mock` + open `/chat?mock=1`).
Start: [docs/PLAN.md](docs/PLAN.md) · [docs/DECISIONS.md](docs/DECISIONS.md) · [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) · [docs/BENCHMARKS.md](docs/BENCHMARKS.md)

## Layout

- `packages/ir` — canonical IR, two layers: authoring `Scene` (package root; versioned Zod schema, validator, SHA-256 identity — the saved/shared artifact) and sampled frame `SceneIR` (`@manimize/ir/frame`; concrete geometry renderers draw), plus the `sceneToFrame` adapter between them.
- `packages/renderer` — renderer port + adapters: Canvas2D (static-layer cache), Three.js (`@manimize/renderer/three`, WebGL2 baseline, drag-orbit), playback clock, fps meter, KaTeX helpers.
- `packages/templates` — the 10 M1 templates + 10 paper POC templates (`paper-*`, see [docs/PAPERS.md](docs/PAPERS.md)) as pure `(params, t) -> SceneIR`: function-plot, derivative-tangent, integral-area, vector-field, pendulum, projectile, wave-interference, sorting-bars, binary-search, matrix-transform-3d.
- `packages/llm` — compatible-provider clients + presets, Jev decision port/points, generation pipeline (prompt, envelope validation, patch, repair FSM).
- `apps/web` — Vite + React 19 + TanStack Router; chat (`/chat`, mobile-first), template gallery, paper POCs, scene stage. Same frontend as desktop and GitHub Pages.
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
bun run test         # vitest (248 tests)
bun run eval:mock    # 20-prompt + decision eval against the mock (28 cases)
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

## BYOK

Chat is **bring-your-own-key** over compatible APIs (see [docs/PROVIDERS.md](docs/PROVIDERS.md)): paste your own key in Settings; web keeps it session-only by default (opt-in remember on device), desktop uses the OS keychain; calls go device → provider directly; keys are never synced, exported, or logged. The optional Jev-compatible decision model ([docs/DECISIONS-API.md](docs/DECISIONS-API.md)) is separately configured and the app works fully without it. No key is needed for galleries, templates, or mock mode. Accounts (magic email link, sync/share only) remain a later milestone. Full guide: [docs/M2.md](docs/M2.md).

## Docs

- [PLAN](docs/PLAN.md) — architecture (ports/adapters) + milestones M0–M6
- [REQUIREMENTS](docs/REQUIREMENTS.md) / [DECISIONS](docs/DECISIONS.md) — timestamped, append-only
- [BENCHMARKS](docs/BENCHMARKS.md) — measured frame times
- [PAPERS](docs/PAPERS.md) — POC paper manifest, selection rationale, Riemann status research
- [RESEARCH](docs/RESEARCH.md) · [OPTIMIZATION](docs/OPTIMIZATION.md) · [CROSS-PLATFORM](docs/CROSS-PLATFORM.md) · [SANDBOXING](docs/SANDBOXING.md) · [SUBAGENTS](docs/SUBAGENTS.md)
