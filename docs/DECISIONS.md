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

## 2026-12-18 21:40 IST — M0+M1 integration (coordinator)
- **One IR package, two layers.** `@manimize/ir` is canonical. Authoring IR at the package root (`Scene`: versioned artifact, declared parameters, timeline tracks, plot expressions, SHA-256 identity). Sampled frame IR at `@manimize/ir/frame` (`SceneIR`: concrete geometry only, moved from the M1 stream's `packages/renderer/src/ir.ts`). Templates are pure `(params, t) -> SceneIR`; authoring scenes reach renderers via `sceneToFrame` (`packages/ir/src/adapter.ts`, M1 subset: axes/circle/line/vector/text/tex + param resolution; plot-expression sampling and track interpolation are M2, never eval). Renderer/templates import frame types from `@manimize/ir/frame`; zod unified on 4.6.7 in `@manimize/ir` only.
- **Workspace unification:** `workspace:*` deps everywhere, per-package `bun.lock`/vitest configs dropped (root `bun.lock` + root vitest only), tests folded into `packages/*/src/*.test.ts` (73 tests). Web aliases workspace packages to TS source in vite + tsconfig paths (no stale dist in dev/build); packages still emit `dist/` for Node consumers (bench). Production web build lands in repo-root `dist/` per the CI contract.
- **Gallery/stage:** 10 templates, Canvas2D adapter (static-layer cache) for 2D, Three.js lazy chunk (WebGL2 baseline, drag-orbit) for `matrix-transform-3d`, sliders from declared params, play/pause/seek, fps + backend indicator, KaTeX DOM overlay (`drawTex:false` on Canvas2D so labels aren't double-drawn). TanStack Store dropped from the web app (local state suffices at M1; re-add when cross-route state appears).
- **Bench is real:** `scripts/bench.ts` measures template sampling + Canvas2D draw-call issue headlessly; all 10 templates p95 ≤ 2.1ms vs the 16.7ms budget (docs/BENCHMARKS.md). GPU raster excluded by design.
- **Tauri native still unbuilt** (no cargo in the VM); skeleton + `bun run tauri` script only. First real desktop build needs a machine with Rust + platform prerequisites.
- Versions added, pinned exact: katex 0.16.47, three 0.170.0, @types/katex 0.16.8, @types/three 0.170.0, @types/node 26.6.12, react-doctor 0.9.23 (matches the advisory workflow pin).

## 2026-12-18 22:23–22:29 IST — POC paper visualizations
- **Paper selection** (docs/PAPERS.md manifest): Jo's four resolved honestly — Wan-Animate-2 (arXiv:2608.06009) is the latest downloadable Wan paper (Wan 3.0 closed/API-only, no paper); Qwen4 exists (Qwen4-35B-A3B open weights Dec 2026, arXiv:2612.17856 analysis paper, no official tech report found); Riemann = Liu's claimed written proof (arXiv:2611.38136) following the machine-checked Alpöge Lean proof, **not peer-reviewed/accepted** (Clay "Active"). Plus DDPM, FlashAttention, LoRA, Mamba, DeepSeek-R1, Scaling Laws for distinct visual concept classes.
- **One scene per paper** as templates `paper-*` (pure (params,t)->SceneIR, sliders, KaTeX), registry in `packages/templates/src/papers.ts`, gallery at `/papers`. Original visualizations, no copied figures.
- **IR extension:** added generic `rect` frame node (center + width/height, world units) + Canvas2D draw — heatmap cells/tokens/matrix blocks/film frames without renderer forks.
- **PDFs via Git LFS** (Jo 22:27): `.gitattributes` tracks `research/papers/*.pdf` (~65 MB, within free 1 GB storage/bandwidth); CI must not pull LFS objects (bandwidth). Push path investigated in PAPERS.md/final report.
- **Cargo/Tauri:** cargo 1.100.1 + Tauri Linux deps installed in VM (`~/.cargo/bin` on PATH); placeholder icon set (sine-wave on teal, PIL) in `apps/desktop/src-tauri/icons/` — replace with real logo later; `cargo check` passes for src-tauri. Cargo.lock committed; `src-tauri/gen/` gitignored (generated).

## 2026-12-19 00:30 IST — M2 grill approved + compatible-API / Jev amendments
- Jo: "y — defaults, start M2" (12-point grill, see REQUIREMENTS.md same timestamp).
- Amendment A verbatim: "Use compatible llm apis, not just openai and anthropic." Decision: provider layer is protocol-family based (OpenAI-compatible chat completions, Anthropic-compatible messages, OpenAI Responses if clean) with configurable providers (name/protocol/base URL/auth style/key optional for local/model), verified preset registry in config, user-editable custom endpoints, capability flags with graceful degradation (streaming dialect, structured-output mode json_schema/tool-use/json_object/prompt-only, model-list failure -> manual id, usage).
- Amendment B verbatim: "Also use jev compatible models for decision points". Decision: optional separately-configured System-One-compatible decision model (TypeSafe Jev shape: state + named noul/choice/score questions -> typed probabilities) behind a Decision port; deterministic/heuristic fallbacks; decision calls never block/break generation (timeout/failure -> fallback, local log). Decision points: intent routing, template ranking, repair triage, quality gate, injection guard. Thresholds in config; probabilities in local decision inspector.
- Coordinator contracts: docs/M2-CONTRACT.md + packages/llm/src/types.ts + config.ts. Estimate: median 45m / p10 20m / p90 120m wall.

## 2026-12-19 00:31 IST — mobile UI, Pages hosting, future APK dilemma
- Jo verbatim: "Also make sure there's a mobile ui as well, and that gh pages can host a version of the app. A future requirement is apk for Android usage"
- Decision: mobile UI + Pages deploy are M2 deliverables (see REQUIREMENTS). Pages = static build, base /Manimize/, SPA fallback; if PAT lacks Pages permission, report the single manual enable step and leave workflow ready.
- Open dilemma D5 (future APK): Tauri v2 Android target reusing this frontend (prior: preferred, one shell codebase, Rust core/keychain carry over) vs Capacitor (mature Android plugins, second shell). Decide when APK milestone starts; M2 protects the seam either way (ports for keychain/fs/HTTP, web fallbacks, touch-first UI).

## 2026-12-19 ~01:30 IST — M2 landed, actuals
- M2 merged to main `6c1e2e7` (47 commits, 8 parallel streams + coordinator integration), pushed via Git Data API exact-SHA. CI run 50410166666: check/unit/build/playwright all success; React Doctor success. Local: check clean (50 max-lines-per-function warnings, 0 errors), 248/248 unit tests, build ok, eval:mock 28/28, e2e 32/32 (incl. chat desktop 4 + mobile 2, screenshots), cargo check + 11/11 Rust tests (stream F), knip report-only (findings mostly internal exports + pre-existing; not gated yet).
- Estimate vs actual: predicted median 45m / p10 20m / p90 120m wall; actual ~60m to green CI (build ~49m, push via Git Data API ~5m, CI ~6m). Variance: integration seams (UI assumed shapes vs real storage/pipeline), mock topic/intent mapping, cancel semantics — not stream build time. Improvement: contract-first worked; next time pin cross-stream function signatures in the contract doc, not just types/testids.
- GitHub Pages: workflow landed (base /Manimize/, 404.html SPA fallback, no LFS pull) but Pages is not enabled on the repo and the PAT cannot enable it (POST /pages 403; configure-pages step failed in run 50410166831). Manual step for Jo: repo Settings → Pages → Source: GitHub Actions, then re-run the Pages workflow. Expected URL: https://jon44ai-svg.github.io/Manimize/
- Honest limits: no live provider/Jev calls (no keys in VM) — wire shapes docs-verified + mock-tested; browser CORS provider-dependent; Tauri keychain untested on real OS; Rust HTTP path buffers (no streaming); desktop app not launched in VM.
