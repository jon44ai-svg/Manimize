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

## 2026-12-19 01:44 IST — mobile bugs reported by Jo (real-device smoke)
- Jo verbatim: "Some bugs on mobile" + 3 phone screenshots of the live Pages build.
- Bug 1: OpenRouter, model google/gemini-helium, "Plot y=sqrt(x^3)" -> HTTP 400 "Provider returned error", no detail/retry. Root causes: structured-output degradation only triggered when the error message named the structured field (aggregator generic errors never match) and only stepped once; error.metadata detail was dropped; failed turns were mapped to "unknown" and rendered as normal bubbles, never entering the error state. Fixes: any 400/422 walks the full degradation ladder (json-schema -> json-object -> prompt-only, bounded, never after a streamed delta, never for 401/403/404/429/5xx/network/abort), learned mode cached per provider+model in the shared client, provider detail (metadata.raw/provider_name, code/type/param) surfaced key-redacted, error state + Retry button in chat UI. No live OpenRouter verification (no key in VM) — mock aggregator-400 seam (mock-reject-*) + unit/e2e instead.
- Bug 2: /chat phone layout — site header + duplicated toolbar pushed chat below fold, fixed bottom nav overlapped content. Fix: compact phone header, app-like 100dvh chat shell, bottom-nav + safe-area padding, internal message scroll.
- Bug 3: KaTeX tex labels huge/overflowing stage, controls clipping. Fix: stage is a container, overlay type/position in cqi units clamped inside overflow-hidden stage, stage-bar wraps, labels never clip.
- Estimate vs actual: predicted median 30m / p10 12m / p90 75m; actual ~33m to integrated local verification (check green, 262/262 unit, e2e 42/42 across reruns — 4 screenshot/context timeouts under parallel CPU contention in this VM, each passing on rerun; CI is the gate). Two parallel streams (provider-400, mobile-layout) + coordinator integration (shared LLM client hoist, degradation e2e).

## 2026-12-19 01:47 IST — M3 export+share approved (sequenced after mobile fixes)
- Jo: "y — defaults, start M3 after mobile fixes". Grill defaults: MP4+GIF+PNG (+WebM if free via same encoder), no SVG; WebCodecs frame-stepped deterministic + worker GIF, MediaRecorder only as fallback (rejected in implementation: realtime capture is non-deterministic — honest unsupported instead, GIF/PNG always work); 720p/1080p, 30/60fps, 16:9/1:1/9:16, trim in/out, sliders+camera baked; reproducibility manifest (IR SHA-256, renderer version, seed, fonts, settings) sidecar + embedded MP4/WebM metadata; URL-hash share links (no server, size cap, hostile-input validation); PNG transparent + 2x; mobile Web Share + download fallback, progress/cancel, worker export, caps in config; no watermark/audio.
- Libraries (research in docs/EXPORT.md): mediabunny 1.66.8 (MPL-2.0, successor of deprecated mp4-muxer/webm-muxer) + gifenc 1.0.3 (MIT), exact pins. Desktop ffmpeg sidecar deferred behind the exportScene port (dilemma/prior in docs/EXPORT.md).
- Share format: /chat#/s/v1g<base64url gzip> envelope {v:1,kind:"manimize.scene",scene}, 8000-char cap, forbidden-key scan + schema validation on decode; landing page with open-in-chat adoption (docs/SHARE.md). Export/share never include API keys (asserted in tests).
- Estimate vs actual: predicted median 60m / p10 25m / p90 150m; actual ~24m to integrated local verification (3 parallel streams: encoder, UI+share, tests; frozen contract held — integration fixes were GIF cap dims in e2e/UI note, SceneStage 150-line split, share-landing assertion, golden grid size). Verification: check green, 292/292 unit, new e2e 9/9 (MP4/GIF/PNG probed by parsing bytes, determinism byte-equality, golden frame, share round-trip/tamper/no-secrets, phone flow). Honest limits: Safari/Firefox/Android encodes untested (probe-gated), TeX baked via serif fallback not KaTeX, headless software H.264 slow.

## 2026-12-19 02:43 IST — UI/UX wave (Jo video review)
- Jo: "This is the current ui. There are some bugs including llm usage isn't counted. Did you also include openrouter as jev api provider? Try to improve uiux and chat interface. Clone openwebui and opencode and use them as reference". Video verified: repeated HTTP 400 bubbles, "Tokens: ? in · ? out" after real OpenRouter calls, "streamed no completion text" failure, decision log all heuristic-fallback with 0% bars, raw settings form.
- Answer: yes — OpenRouter System One (Jev) preset shipped in M2 (openrouter-systemone, https://openrouter.ai/api/v1/systemone); it was undiscoverable in Settings, fixed in this wave with a decision-model card + one-tap "use my OpenRouter key" + test-decision.
- Reference clones: reference/open-webui (Open WebUI License) + reference/opencode (MIT), gitignored, patterns only — see docs/UIUX-REFERENCES.md.
- Usage root cause hypothesis: OpenRouter usage accounting is opt-in (usage:{include:true}); reasoning deltas dropped made reasoning-only streams look empty. Fixes: per-dialect usage request/parse incl. provider-reported cost, empty-stream auto-retry non-streaming once with informative error.
- Estimate: median 75m / p10 35m / p90 180m; hypothesis usage is dialect plumbing, chat UI is bulk. Streams: usage pipeline / chat UI / settings+inspector, frozen TokenUsage {inputTokens,outputTokens,costUsd,reasoningTokens}.
- Outcome 2026-12-19 ~03:23 IST: usage counted per dialect (OpenRouter usage.include opt-in + cost, reasoning tokens), empty-stream auto-retry non-streaming once, chat overhaul (conversations, model selector, composer, message actions, collapsed turn cards, scene cards, chips, markdown+KaTeX), settings cards + test connection/decision + one-tap OpenRouter Jev key, inspector summary/grouped log. Actual ~33m wall vs median 75m (3 parallel streams, frozen TokenUsage; integration: config union, DecisionLogEntry.usage parsers, inspector props, e2e reveal/testid fixes; stale preview server caused one false e2e failure round). Check green, 330/330 unit, uiux e2e 4/4 + chat/chat-mobile reruns green. No live-key verification (mock/stub only).

## 2026-12-19 11:02 IST — M4 Python sandbox approved + stream A core
- Jo approved: Pyodide in-browser, LLM Python emits scene IR via whitelisted API only (`emit_scene(ir_dict)`, exactly once), no network/fs/key access, 5s CPU/time cap, default-deny, lazy-load.
- Stream A (`@manimize/sandbox`, branch feat/m4-sandbox): typed `SandboxRunner` port, worker adapter with terminate+respawn timeout enforcement, fresh worker per run by default, restricted builtins + import allowlist + audit-hook denial, empty `jsglobals`, post-load network-global deletion, code/output/emitted caps, host-side IR Zod validation, structured errors. Decisions + honest limits (no hard memory cap in Pyodide 0.29.5; CDN default vs self-host seam; browser e2e pending integration) in docs/SANDBOXING.md.
- Dilemma/prior: asset hosting — pinned jsDelivr CDN default (zero Pages weight, offline limitation on first Python use) vs self-hosted ~12MB in `public/pyodide` (offline-honest, heavier deploy). Prior: self-host at integration time via the copy-assets script; seam is the `indexURL` option either way.
## 2026-12-19 11:02 IST — M4 Python escape hatch approved (shim, not real Manim)
- Jo asked "Why not run real manim?" then "y" to grill defaults: M4 sandbox before M5 accounts; Pyodide in-browser first (Tauri CPython sidecar seam later); LLM Python emits scene IR via whitelisted API only — no network/filesystem/keys, 5s cap, default-deny.
- **Decision: Manim-like shim subset** (Scene/play/Create/FadeIn/Transform/Write/Axes/plot/Dot/Line/Arrow/Circle/Square/Rectangle/Text/MathTex/ValueTracker+always_redraw → IR nodes/tracks/slider params), NOT real Manim (Cairo/ffmpeg/TeX, per-frame Python, can't run on Pages/phone, video output kills interactivity; real Manim only as possible future desktop sidecar escape hatch). Coverage contract: docs/MANIM-SHIM.md (supported/partial/unsupported; structured UnsupportedError with alternatives feeds the repair loop).
- Stream B (feat/m4-shim): @manimize/manim-shim package (shim source + PythonSandboxPort seam for stream A runner + mock + CPython golden tests), python envelope kind in the llm pipeline (advertised only when a runner is wired; failures repair), chat Python code+status card. Dilemma kept open: slider-bound positions / tracker.animate.set_value have no IR slot — refuse with alternatives rather than bake frames (prior: interactivity over Manim fidelity).

## 2026-12-19 11:02 IST — M4 grill Q&A (full record) + integration outcome
- Q: Why not run real Manim? A: real Manim needs Cairo/ffmpeg/TeX, renders per-frame in Python, and outputs video — it cannot run in the browser, on the phone, or on GitHub Pages, and video kills sliders/interactivity. Decision: Manim-like **shim subset** compiling once to Scene IR (docs/MANIM-SHIM.md coverage contract); real Manim remains a possible future desktop-sidecar export only.
- Grill defaults approved ("y"): M4 sandbox before M5 accounts; Pyodide in-browser first (Tauri CPython sidecar seam later); LLM Python emits scene IR via whitelisted API only — no network/filesystem/keys, 5s cap, default-deny; Tauri Android debug APK spike in parallel; 20-prompt eval deferred until after M4; M5 magic-link accounts/sync-artifacts-only unchanged. Estimate: median 60m / p10 30m / p90 150m.
- Integration (coordinator): merged feat/m4-sandbox + feat/m4-shim + feat/android-apk. Contract reconciliation: sandbox prelude gained a host-trusted `setupCode` tier — shim source execs pre-lockdown (full builtins, real imports, captures exec/compile/globals), registers fake `manim`/`manimlib`/`numpy` with the restricted importer, and execs user code with restricted builtins; the web adapter (`apps/web/src/chat/pythonSandbox.ts`) wraps `__manimize_run__(code)`, routing success through `emit_scene` (host IR validation) and shim failure back as the structured envelope for repair. Injected into `runGeneration` (python kind now advertised).
- Asset decision resolved: **self-host** Pyodide 0.29.5 (~12MB) via `copy:pyodide` build step into gitignored `apps/web/public/pyodide/` (CI/Pages/Tauri builds copy; dist verified to contain them); `indexURL = BASE_URL + pyodide/`; worker + assets lazy-load only on a python turn (e2e asserts zero /pyodide/ requests for scene turns, same-origin fetches after). CDN remains the sandbox package default for other consumers. Tauri CSP gained `script-src 'wasm-unsafe-eval'` + `worker-src 'self' blob:` for Pyodide in the Android/desktop webview.
- Outcome 2026-12-19 11:48 IST: main `4fa41b6` pushed; check green, 411/411 unit, e2e 58/58 across reruns (local export-MP4 timeout under VM contention, green on rerun; CI playwright job likewise failed attempt 1, green attempt 2 — contention flake pattern, not M4). Pages deploy green; live https://jon44ai-svg.github.io/Manimize/ 200 and all five /Manimize/pyodide/ assets 200. Android APK workflow dispatched on main: run 50472209282 success in ~5m, artifact `manimize-android-debug-apk` (54.7MB, id 17303194301); artifact download via PAT helper blocked by redirect/host restriction, so no local APK file yet (tag `android-v*` run would attach it to a public Release). Actual ~46m wall from 11:02 approval vs median 60m predicted (3 streams + integration; variance: contract reconciliation needed a new trusted-setup tier, two adapter bugs found by tests — JS null crossing toPy, abort-before-listener race). Not yet verified: live-key python turn, Jo's realme (Pages python latency + APK install/run), Android webview Pyodide.

## 2026-12-19 18:55 IST — M5 magic-link stream (feat/m5-magic-link)
- Jo approved implementing remaining M5 tasks. No Supabase credentials exist, so: full client behind a config seam (project URL + anon key entered in Settings → Account & sync, stored device-locally), honest not-configured/signed-out/link-sent/signed-in states, explicit local-demo/mock mode when unconfigured. Manual step for Jo (create project, paste SQL schema+RLS, set redirect URLs, paste URL+anon key) in docs/M5-ACCOUNTS.md.
- Decision: hand-rolled GoTrue Auth REST + PostgREST over injected platformFetch, no supabase-js dependency (seam is the AccountBackend port; mock adapter implements it for tests/demo). Magic link + email OTP both supported; redirect-hash completion + token refresh before sync.
- Sync artifacts only: chat projects LWW by updatedAt + tombstones (deletion in conversationStore records one); allowlist payload rebuild + forbidden-field deep scan; BYOK keys/settings never read by sync, asserted in tests (polluted record cannot leak). Manual sync button, no realtime; whole-project LWW, no per-message merge.

## 2026-12-19 18:54 IST — M5 + concepts-100 wave: decisions
- Jo approved (18:54 IST): implement all remaining M5 magic-link tasks
  PLUS mine the 10 PDFs for 100 concepts (10/paper, cited) with a
  visualization for each, as one parallel wave (~3h predicted median).
- M5 config seam: no Supabase project exists yet, so the client ships
  complete behind a config seam (project URL + anon key entered in
  Settings → Account & sync, device-local) with honest
  not-configured/signed-out/link-sent/signed-in states and an explicit
  local-demo mode. Manual step for Jo: create the Supabase project,
  paste the schema+RLS SQL, set redirect URLs, paste URL + anon key
  into Settings (full runbook: docs/M5-ACCOUNTS.md). Sync is artifacts
  only (chat projects, LWW + tombstones); BYOK keys/settings never sync.
- Concepts-100: original visualizations only (no copied figures/text),
  one deterministic interactive scene per mined concept, each citing
  section/page/equation. Canonical `ConceptViz` type + `allConcepts`
  (100 = 10 papers × 10) in packages/templates/src/concepts/index.ts;
  paperIds normalized to readable slugs (attention, scaling-laws,
  diffusion, flash-attention, lora, mamba, deepseek-r1, wan-animate-2,
  riemann-grh, qwen4-35b-a3b); exported via the
  `@manimize/templates/concepts` subpath, not the templates barrel —
  barrel-exporting pulled all 100 scenes into the entry bundle
  (measured +116kB / +43kB gzip), defeating the lazy gallery chunk;
  catalog in docs/CONCEPTS-100.md +
  docs/concepts-100.json, per-stream records kept in docs/concepts/.
  Gallery at /concepts: search + paper filter, paginated text cards
  (no canvas mounts), one lazily-rendered scene, #/c/<id> deep links.
  Honesty: GRH paper is a claimed, unreviewed proof (captioned in its
  scenes); Qwen4 curves interpolate between measured endpoints.
- Android: the android-v0.1.0 Release tag was NOT created — Jo did not
  tap/approve it; the CI debug APK remains an artifact only.
- Eval: mock harness 28/28 (20 generation + 8 decision cases against
  the mock provider; docs/EVAL.md). Live-key eval still needs Jo's key
  and has not been run.

## 2026-12-20 02:11 IST — bug/feature wave (Jo screenshots)

Jo verbatim: "Some bugs. Providers should be toggleable, add logs import export. Use openwebui as reference for chat concepts and features. Add logs export especially on error. Add dynamic movement times"
Jo verbatim 02:19 IST: "Also add following features: Favorite models, choosing openrouter provider, viewing model pricing, throughout and estimated time per task, finding best model for tasks given your analysis of tradeoffs per the 100 tasks" (throughput).
Decisions: deterministic pre-repair (salvage JSON, alias/drop unknown-target tracks) before LLM repairs; compact repair prompts; turn budget 150s/60k tokens/$0.50 + non-convergence stop; reasoning default low+excluded, length-retry never identical, usage counted on failures; learned per-model reliability warning. Toggleable providers + favorites + model browser (pricing/throughput/ETA) + OpenRouter upstream routing (pin/sort/fallbacks/max-price) + 100-task eval harness with Pareto tradeoffs, seed guidance labeled UNVERIFIED. Structured local logs with redaction, export/import, one-tap export on error cards. Open WebUI concepts adopted: search, pin/rename/duplicate, regenerate, temporary chat, slash commands, ratings; rejected folders/tags/multi-model/RAG/voice/branching (single-user BYOK scene app). Dynamic movement times: timeline.tempo (optional, absent=1, hash-stable) + per-track delay/duration/easing editing, export respects tempo. Phone /chat: site chrome hidden, Export/Import in drawer.

## 2026-12-20 02:14 IST — Android APK grill (Jo: "y — defaults, build the APK")
Accepted defaults: Tauri v2 Android; package app.manimize.android (irreversible); one stable test keystore + monotonic versionCode, in-place upgrades, Play keystore later; sideload via GitHub Release + APK file in chat, no Play; full offline bundle incl. Pyodide; Android Keystore-backed keys via keyring crate android backend, Rust HTTP provider calls, keys never synced/exported/logged; parity chat/stage/export/share, deep links (manimize:// + https host intent filter; verified App Links need assetlinks.json at jon44ai-svg.github.io root which is outside this repo, so unverified intent filter + custom scheme), logs/project file import-export; minSdk 26 arm64; in-app update check prompt-only. Phase 2 starts only after phase 1 pushed/CI+Pages green/live-verified.
Keystore custody: PAT lacks Actions-secrets permission (403 on secrets/public-key, 2026-12-20), so stable test keystore lives outside the repo at ~/workspace/manimize-signing/debug.keystore on the VM; CI APK is re-signed locally with it before delivery. Losing it = future builds cannot upgrade in place; back it up. Certificate SHA-256 fingerprint (public): C0:D1:DC:17:49:D8:51:AD:CA:57:4F:5D:7B:DD:4F:FE:15:04:3B:BC:40:B9:10:7B:65:04:B5:5A:C7:99:7B:D8. Prior ephemeral-signed CI APK was never delivered to Jo, so first delivered build upgrades over nothing — no uninstall trap.

## 2026-12-20 03:04 IST — OpenRouter inference-provider clarification
Jo verbatim: "By Openrouter i also meant inference provider eg fireworks and groq". Scope confirmed: upstream inference provider behind an OpenRouter model (Fireworks, Groq, Together, DeepInfra, …), named explicitly in UI with per-provider pricing/throughput/latency/quantization/uptime, pin/order + only/ignore + quantizations + fallback behavior; served-by inference provider (response `provider`/`provider_name` metadata) shown in turn status detail and logs ("OpenRouter via Fireworks"). Fireworks also added as direct preset (OpenAI-compatible https://api.fireworks.ai/inference/v1, docs.fireworks.ai/nexus/apis-and-sdks; model ids accounts/fireworks/models/<slug>), same toggle/favorite treatment. Groq direct already existed.

## 2026-12-20 09:20 IST — wave 3 (Jo APK v0.2.0 retest on realme)
Jo verbatim: "Logs didn't export. Also some bugs. UI isn't 100% optimized for mobile. There should be export and import artifact file. An artifact should be able to contain multiple diagrams. An artifact should be able to include text explanations: Artifact Prompt is injected after system prompt and custom user prompt/customization"
Evidence (10 screenshots): Export logs tap did nothing (Android WebView blob-download); model-list fetch stuck + catalog "signal timed out" leaving "no model chosen" despite OpenRouter key set; "Provider toggles are unavailable." banner while toggles work; OpenRouter "No key" vs "Key set ••••"; header "OpenAI / no model"; Settings/Account + model dropdown clipped at left edge (horizontal overflow); "Desktop app (Tauri) — keys in OS keychain" label on Android.
Decisions: platform save/share port for ALL exports (Android Tauri save/share, web download, clipboard fallback, toast never silent); generous fetch timeouts + progress/cancel/retry + persistent model/catalog cache (stale-labeled) + built-in shortlist; hydration single source of truth, no false banners; mobile overflow audit 390/412 with e2e scrollWidth assertions; artifact = ordered multi-diagram + text (markdown/KaTeX) blocks, .manimize.json export/import (hash, caps, secret scan, preview); prompt layering exactly system -> custom user prompt/customization -> artifact prompt -> conversation context, inspector shows layer stack; LLM envelope extended backward-compatibly. Ship web + APK v0.2.1 versionCode 2001, same stable keystore, in-place upgrade. Predicted median 60m, p10 30m, p90 150m incl integration/CI/Pages/APK.
## 2026-12-20 09:21 IST — wave3 stream B: fetch timeouts, hydration, mobile UI (Jo APK screenshots)

Root causes (evidence in code): model-list/catalog JS deadlines were 30s
while the Tauri Rust proxy would wait 120s and buffers the whole body
over IPC — on a phone network the JS side aborted first with a bare
"signal timed out", no cancel/retry/cache, and an empty picker. Settings
hydrated asynchronously after first render, so the header/settings
briefly showed the OpenAI preset with "no model / No key" before the
configured OpenRouter config swapped in; provider toggles were an
optional controller seam whose absence rendered a false "Provider
toggles are unavailable." banner. Mobile left-edge clipping: fieldset
min-inline-size:min-content stretched panels past the viewport; the
model menu was absolutely positioned and could hang off-screen.
Decisions: discovery deadlines 90s (endpoints 45s), Rust proxy default
180s (always above the longest JS deadline so JS names the timeout);
progress + cancel + retry on every discovery fetch; persistent cache
of the last model list + catalog labeled stale with timestamp; built-in
OpenRouter shortlist (labeled built-in, refreshable) seeds first run;
when a key is set and no model is chosen, preselect once per provider
(favorite first, else the cheap shortlist default
deepseek/deepseek-chat) shown plainly in header/settings — Jo was
blocked otherwise; clearing it manually sticks. Synchronous
settings/key hydration (local/session storage) with a `hydrated` flag
for loading states; toggles/useOpenRouterKey required in the
controller type. Mobile: overflow-x clip guard + root-cause fixes,
model menu as in-viewport fixed sheet, >=16px form text, drawer fills
height, safe-area padding, visualViewport keyboard height, Android
(not Desktop) platform label. E2E overflow assertions at 390/412px in
e2e/mobile-overflow.spec.ts.
## 2026-12-20 09:21 IST — artifact core (wave 3 stream C)
Jo verbatim: "There should be export and import artifact file. An artifact should be able to contain multiple diagrams. An artifact should be able to include text explanations: Artifact Prompt is injected after system prompt and custom user prompt/customization"
Decisions (docs/ARTIFACT.md): artifact model in @manimize/ir (embeds Scene; llm/web depend on ir) — ordered diagram/text blocks, artifactPrompt, caps 50 blocks/20 diagrams/20k markdown, content hash excluding metadata. File format `.manimize.json` plain JSON {format, schemaVersion, exportedAt, contentHash, artifact}; hostile import (4MB cap, secret-field scan mirroring share list, unknown fields dropped+warned, hash mismatch warns but imports — integrity hint, not signature, hand-edits supported). Prompt layers exact order system -> custom user (new global setting, own storage record, 4k cap) -> artifact -> conversation; instruction layers merge into one system message, assemblePromptLayers exposes {name,text,chars} for inspector. Envelope kinds artifact + artifact-patch added backward-compatibly (bookkeeping auto-filled, diagram scenes through same checks/caps, last diagram unremovable); GenerationResult.artifact/artifactOps, scene = first diagram. Conversation owns artifact (ChatProject/ProjectSnapshot, migrate-from-scene for old records/exports/share, sync allowlist, session replaceArtifact, outcome stored on conversation+message; undo stays scene-only). Eval suite 100 -> 110 tasks (artifacts category), mock fixtures; mock gates eval 30/30 + artifacts 10/10, live-key still Jo's. UI is stream D.
## 2026-12-20 09:31 IST — wave3 stream D artifact UI + custom prompt UI (branch wave3/artifact-ui)
Jo asks (2026-12-20 09:20 IST): export/import artifact file, artifact = multiple diagrams + text explanation blocks, prompt layering system -> custom user prompt/customization -> artifact prompt. Decisions (stream D, adapter-first because stream C artifact core lands in parallel): UI consumes only `apps/web/src/artifact-ui/artifactAdapter.ts` (mirrored types in artifactTypes.ts; temporary local .manimize.json envelope in artifactFileLocal.ts; sample artifact gated behind ?artifactSample=1, never production default). Integrator rewires that one module: conversation.artifact seeding/persistence, stream C file format, stream A platform save port (download anchor until then), real system-layer text in promptLayers. Custom user prompt persists in its own localStorage record (`manimize.customUserPrompt.v1`, disabled-providers settings pattern) until folded into AppSettings/stream C. Artifact edits/imports are session state until conversation.artifact persistence lands. Diagram blocks reuse SceneStage (sliders/tempo/timeline/export per diagram); reorder is up/down buttons, no drag.

## 2026-12-21 11:09 IST — Wave 4 (Jo verbatim)

> "Improve the ui on landscape. plan user flows. Enable 3d rendering and color, narration, speech recognition for transcribing prompts, export with download"

Decisions (defaults, imperative — no grill): landscape phone split chat|stage with side rail, portrait unchanged; docs/USER-FLOWS.md maps 10 flows with friction fixes/parked reasons; 3D IR nodes axes3d/surface3d/points3d/line3d/vector3d/curve3d/solid3d + palette/background/camera3d, all optional and hash-stable for pre-wave-4 scenes, mixed 2D+3D composites Three under Canvas2D (interactive stage and export); palettes default/viridis/plasma/colorblind/mono with contrast-tested tokens, color used semantically in LLM guidance; narration play-through with per-block editable script (artifact text-block `narration` field), Web Speech TTS on web, Android native TextToSpeech plugin with honest WebView fallback and engine label, TTS audio capture into MP4 declared not reliably possible in-browser — script .txt/.srt export is the path; speech recognition mic in composer, interim transcript editable, never auto-send, en-US/he-IL, Android SpeechRecognizer + RECORD_AUDIO, unsupported explains itself; every export one primary Download with dated filename, progress, toast with path/failure (audit table in docs/EXPORT.md). APK v0.3.0 versionCode 3000, same stable signing, in-place upgrade over v0.2.1. Predicted median 90m/p10 45m/p90 210m.
