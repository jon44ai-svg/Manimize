# Requirements (Jo, timestamped, append-only)

## 2026-12-18 20:58 IST — concept
- Windows app/website; chat with an LLM on API tokens; it writes Python or JSON rendering artifacts for physics and 3D simulations and explanations of math/physics/CS concepts, 3Blue1Brown-like; Manim (Grant's library) as reference.

## 2026-12-18 21:15 IST — decisions + instructions
- Templates and classes, optimized for reproduction and speed.
- Tauri sounds nice (Rust). Use Rust where useful, and GPU.
- Python renderer sandboxed so machine stays secure (question; default yes — see SANDBOXING.md).
- BYOK (bring your own API key).
- Interaction: orbit/zoom + parameter sliders the LLM declares (Q5 "sure").
- Cross-platform; accounts with magic email link.
- Name: **Manimize** (manim + minimize + oxidize).
- Start with research (budget: 2 minutes of work), work in a specific folder (~/workspace/manimize), clone relevant projects for inspiration incl. Manim itself.
- After research: write plans for research, work, subagent splitting, optimization, cross-platform, sandboxing, etc.

## Standing rules (from mc-mobile)
bun/pnpm over npm, uv over pip; strict TS, SOLID for non-one-offs; oxc (oxlint/oxfmt), Vitest, Playwright/Puppeteer; plan first, grill when unsure; 3–10 subagents/task; git worktrees + logical commits; no destructive rm; requirements/decisions persisted timestamped append-only; generic/reversible seams (ports/adapters); estimation: hypothesis + predicted vs actual, Bayesian model (raw estimates ~3× high, multiplier ×0.31).

## 2026-12-18 21:29 IST — M0 defaults approved ("y")
- Use the existing public GitHub repo `jon44ai-svg/Manimize` (default branch `main`).
- SHA-256 for content-hash identity: canonical IR, artifacts, and render caches.
- Separate kanban board for Manimize (not the mc-mobile board); per-project estimation data.
- M0 in parallel streams with worktrees; CI from the start: SHA-pinned actions, bun frozen install, check/test/build, Playwright smoke; react-doctor advisory if the shell is React-based.
- Benchmarking from M0: headless template frame-time measurement (scripts/bench.ts) so the OPTIMIZATION.md targets (60fps preview, slider <16ms, export ≥2× realtime) are measurable, not aspirational.

## 2026-12-18 ~21:35 IST — M0+M1 build approved and integrated
- Jo approved building M0+M1 in `~/workspace/manimize` and pushing `main` to the public repo. Delivered: bun-workspace monorepo, canonical IR (authoring + sampled frame layers), Canvas2D + Three renderer adapters, 10 templates with sliders/KaTeX labels, gallery + scene stage (play/pause/seek/fps), CI + react-doctor advisory, headless bench, Playwright e2e with actual-footage screenshots. Tauri desktop remains a skeleton until built on a machine with cargo.

## 2026-12-18 22:23–22:27 IST — POC paper visualizations
- Download 10 research papers (Attention Is All You Need, latest Wan release, Qwen4 release, Riemann hypothesis proof, etc.) and create visualizations for each concept presented in each of them; these visualization artifacts are for the POC.
- Read online about the Riemann hypothesis proof; honest status in docs/PAPERS.md.
- Commit the PDFs with Git LFS.

## 2026-12-19 00:30 IST — M2 approved ("y — defaults, start M2") + amendments
Jo approved the 12-point M2 grill defaults: chat+BYOK (desktop OS keychain; web session-only by default, opt-in remember with warning; keys never synced/logged/exported); device talks directly to provider (desktop Rust HTTP fallback if CORS blocks); model list fetch + manual override, nothing hardcoded as only option; structured output vs Scene IR + Zod/semantic validation (never eval) + repair loop max 3, then error + raw; first turn full scene, later JSON Patch, SHA-256 snapshots, undo/redo; streaming partial render never replacing last good scene until validated, cancel + timeout; system prompt = template catalog + IR schema + few-shot, current scene + slider state each turn, token usage per turn, no invented costs; local-only persistence (IndexedDB/Tauri fs), export/import JSON, accounts/sync stay M5; chat left / stage right, tabs narrow, read-only JSON inspector, galleries untouched; safety caps in config; mock provider + fixtures in CI (no real keys), 20-prompt eval harness, mc-mobile code disciplines (skill + hooks + oxlint in CI, files ≤150 lines, no any/as/!/excessive ?/?. , indicative names, config-not-magic, tiny functions, explicit generation FSM, knip gate), parallel worktrees, kanban + estimation, push main when CI 100% green.
Amendment A (Jo, verbatim): "Use compatible llm apis, not just openai and anthropic."
Amendment B (Jo, verbatim): "Also use jev compatible models for decision points"
Estimate pre-registered before building: median 45m wall, p10 20m, p90 120m. Hypothesis: parallel streams + existing IR/renderer make M2 mostly integration. Task class: feature-milestone (parallel-agent).

## 2026-12-19 00:31 IST — mobile UI + GitHub Pages + future Android APK
Jo (verbatim): "Also make sure there's a mobile ui as well, and that gh pages can host a version of the app. A future requirement is apk for Android usage"
- Mobile UI first-class in M2: responsive touch-first (one-handed chat/stage/settings nav, touch orbit/pinch-zoom, large slider targets, no hover-only affordances, ~390px phone + tablet), Playwright mobile-viewport e2e + phone/desktop screenshots.
- GitHub Pages hosts a working version: static build for jon44ai-svg/Manimize project site under /Manimize/ (asset paths, router base, SPA deep-link fallback), Pages deploy workflow, CI must not pull LFS, live URL verified 200 with current build. Web BYOK rules apply; CORS limits documented per provider family.
- Future: Android APK — record only, do not build in M2; protect portable-frontend seam (no desktop-only APIs outside ports with web fallbacks); PWA manifest/icons if trivially cheap.

## 2026-12-19 11:02 IST — M4 Python sandbox + Android APK spike approved (grill)
Jo asked "Why not run real manim?" then "y" to the grill defaults:
- **Order**: M4 Python sandbox before M5 accounts; 20-prompt eval deferred until after M4; M5 magic-link accounts/sync-artifacts-only plan unchanged.
- **Runtime**: Pyodide in-browser first (Tauri CPython sidecar seam later). LLM Python emits scene IR via whitelisted API only — no network/filesystem/key access, 5s cap, default-deny, lazy-load only on a python turn.
- **Shim, not real Manim**: Manim-like shim subset (Scene/play/Create/Transform → IR), NOT real Manim — Cairo/ffmpeg/TeX and per-frame Python cannot run on Pages/phone and video output kills interactivity; real Manim only as a possible future desktop sidecar escape hatch.
- **Android**: Tauri Android sideloadable debug APK spike in parallel with M4.
- Estimate pre-registered: median 60m / p10 30m / p90 150m wall (3 parallel streams + integration).

## 2026-12-19 18:54 IST — M5 completion + 100 concepts from 10 papers approved
Jo approved implementing all remaining M5 magic-link tasks PLUS mining
the 10 research PDFs for 100 concepts (10 per paper, cited) and creating
an interactive visualization for each, launched as one parallel wave
(~3h predicted median):
- M5: Supabase magic link + OTP behind a config seam with a working
  no-account mode; no Supabase project exists yet — Jo's manual step is
  creating it and pasting the project URL + anon key into Settings
  (docs/M5-ACCOUNTS.md). Sync artifacts only; BYOK keys never synced.
- Concepts: `docs/CONCEPTS-100.md` catalog (100 concepts, 10/paper,
  section/page citations), 100 original interactive scenes in a
  searchable, mobile-first, lazy-rendered gallery (no copied figures).
- Eval: mock 20-prompt eval harness; live-key eval still needs Jo's key.

## 2026-12-20 02:11 IST — bug/feature wave requirements
Jo verbatim asks recorded in docs/DECISIONS.md (same timestamp): toggleable providers, logs import/export especially on error, Open WebUI chat concepts, dynamic movement times; 02:19 IST favorite models, OpenRouter provider choice, pricing/throughput/ETA per task, best model per 100-task tradeoff analysis. Screenshots evidenced DeepSeek-v4.1-flash repair non-convergence (~100s, 28-35k in tokens), meta/muse finish=length with usage "?", duplicated mobile chrome, giant provider list with truncated model id.

## 2026-12-20 09:20 IST — wave 3 requirements
Jo verbatim recorded in docs/DECISIONS.md (same timestamp): logs export must work on Android; mobile UI 100% optimized; export/import artifact file; artifact contains multiple diagrams + text explanations; artifact prompt injected after system prompt and custom user prompt/customization.

## 2026-12-21 11:09 IST — Wave 4 requirements (Jo verbatim)

"Improve the ui on landscape. plan user flows. Enable 3d rendering and color, narration, speech recognition for transcribing prompts, export with download"
