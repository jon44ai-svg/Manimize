# Decisions / Q&A / dilemmas (timestamped, append-only)

## 2026-12-18 21:15 IST
Q&A (Jewel grill → Jo):
- Platform: website-first default proposed → Jo: Tauri sounds nice, cross-platform required. **Decision: Tauri v2 desktop (Win/Mac/Linux) + same web frontend as website; mobile later.**
- Renderer: JSON-first proposed → Jo: templates/classes optimized for reproduction+speed; Rust+GPU where useful. **Prior (Jewel): JSON scene IR primary (interactive GPU preview), Python/Manim-style code as escape hatch + export; IR is the reproducibility unit.**
- LLM: **BYOK decided.** Keys never leave device (OS keychain via Tauri; browser: local-only storage, never sent to our servers).
- Audience/accounts: **accounts with magic email link** (sync/share), app usable without account locally (prior).
- Interaction: **orbit/zoom + LLM-declared parameter sliders — yes.**
- Name: **Manimize.**
- Sandboxing: Jo asked "should the python renderer be sandboxed?" **Answer: yes, default-deny** — LLM code + shared templates are untrusted input even on own machine (prompt injection, malicious shared artifact, destructive bug); BYOK key theft is the crown jewel. See SANDBOXING.md.
- Research budget: 2 minutes sprint, then plans. No app build yet.

Open dilemmas:
- D1: GPU renderer in webview (WebGPU/Three.js, shared with website) vs native wgpu in Rust core (faster export, more work, two renderers). Prior: webview first, wgpu seam for export/offline render.
- D2: Python execution: Pyodide/WASM (safe, slow startup, no Manim native deps) vs sandboxed CPython sidecar (real Manim, platform sandbox complexity). Prior: JSON IR covers 90%; Python sidecar sandboxed for export/escape hatch.
- D3: Auth provider: Supabase (magic link + Postgres + storage, fast) vs self-host (control, ops). Prior: Supabase for v1, auth behind port.
- D4: TeX: real LaTeX subprocess (slow, heavy install) vs KaTeX/MathJax→SVG cached (fast, subset). Prior: KaTeX first, TeX optional sidecar.

## 2026-12-18 21:29 IST — Jo "y" to M0 defaults
Jo approved the proposed M0 defaults as-is ("y"). Recorded decisions:
- **Repo: existing public `jon44ai-svg/Manimize`** on GitHub — use it, don't create a new/private repo. Default branch `main` (CI triggers on `main`).
- **Content hash: SHA-256.** Canonical JSON scene IR bytes, artifact identity, and cache keys (TeX/KaTeX→SVG, tessellation, segments, frames — see OPTIMIZATION.md) are SHA-256 digests; reproduction manifest pins IR hash + renderer version + fps/res + fonts/assets + seed.
- **Kanban: separate board for Manimize**, not shared with mc-mobile. Estimation data stays per-project; the mc-mobile multiplier (×0.31) is only a prior for Manimize predictions until its own observations accrue.
- **M0 proceeds in parallel streams** (scaffold / IR schema / CI+docs+benchmark / …), one worktree+branch per stream, coordinator integrates behind a green-CI merge gate.
- **CI shape (stream C):** SHA-pinned GitHub Actions (pins/pattern reused from mc-mobile, Dependabot keeps them fresh), bun frozen-lockfile install, `check` + `test` (Vitest) + `build` + Playwright smoke (headless Chromium/SwiftShader, WebGL2 baseline; WebGPU opt-in only, never silently falling back). React Doctor advisory (`blocking: none`) — applicable only if the M0 shell is React-based (incl. TanStack Redact); delete the workflow if it isn't. Tauri/Rust Win/Mac/Linux matrix deferred until `src-tauri/` lands.

## 2026-12-18 21:31 IST — M0 scaffold (Stream A)
- **React 19 over Redact for M0.** Redact is pre-1.0 and untested inside the Tauri webview (Win WebView2 / macOS WKWebView / Linux WebKitGTK); M0's hypothesis is "one codebase builds web+desktop", so the shell uses the boring, proven option. Reversible seam: app code imports only `react` / `react-dom/client`; a later swap is a `resolve.alias` in `apps/web/vite.config.ts` + tsconfig paths, no component rewrites expected. Revisit once the Tauri shell is verified on real OSes.
- Monorepo: bun workspaces — `packages/ir` (versioned Zod scene schema v1, validator with named errors, stable stringify + SHA-256), `packages/renderer` (renderer port + stub adapter), `packages/templates` (template registry stub), `apps/web` (Vite + React 19 + TanStack Router/Store), `apps/desktop` (Tauri v2 skeleton; not built in VM — no cargo, see apps/desktop/README.md).
- Versions pinned exact: react/react-dom 19.3.1, vite 8.4.4, zod 4.6.7, @tanstack/react-router 1.171.0, @tanstack/react-store 0.11.4 + @tanstack/store 0.11.3 (no 0.11.4 exists for the core package; verified at install), vitest 5.1.2, oxlint 1.98.0, oxfmt 0.83.0, @playwright/test 1.66.0, typescript 7.1.2, @tauri-apps/cli 2.13.1.
