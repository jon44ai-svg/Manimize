# Plan — Manimize

## Architecture (ports/adapters, generic seams)
```
Chat UI (TS, strict) ── LLM port (BYOK, provider adapters: Anthropic/OpenAI/…)
        │ structured output / JSON Patch
Scene IR (versioned JSON, Zod schema) ── templates/classes library (typed, golden-tested)
        │
Renderer port ─┬─ WebGPU/Three.js + Canvas2D (webview+web, interactive, sliders/orbit)
               ├─ Python/Manim escape hatch (sandboxed sidecar/Pyodide, export)
               └─ wgpu headless (later: batch/4K/CI export)
Export: fixed-timestep offscreen frames → ffmpeg sidecar (Rust-orchestrated)
Shell: Tauri v2 (Rust core: keychain, fs, sidecars, updater) + same frontend as website
Accounts (optional): Supabase magic link+OTP; sync artifacts only, never keys
```
Principles: IR is the artifact (reproducible: IR+renderer version+seed+fonts pinned); templates constrain LLM to known vocabulary; edits are patches; everything renderer/provider/auth behind ports.

## Milestones (predicted median, model-adjusted ×0.31 from raw; hypothesis each)
- M0 Scaffold: Tauri+web monorepo (bun, oxc, Vitest/Playwright), CI, IR schema v1 + validator. Raw 600m → **~185m**. H: one codebase builds web+desktop.
- M1 Renderer core: IR→Canvas2D/Three, timeline/tracks, params/sliders, orbit, 10 templates (axes/plot/vector/pendulum/orbit/…). Raw 1200 → **~370m**. H: 60fps interactive preview of template scenes.
- M2 Chat+LLM: BYOK keychain, provider adapters, structured output, streaming partial render, repair loop, patch edits. Raw 900 → **~280m**. H: prompt→artifact <30s, ≥80% first-try valid.
- M3 Export: deterministic frames→ffmpeg mp4/gif, KaTeX tex nodes, share link/file. Raw 600 → **~185m**.
- M4 Python escape hatch: sandboxed runner (Pyodide first), Manim-style template API in Python→IR or frames. Raw 900 → **~280m**.
- M5 Accounts/sync: Supabase magic link+OTP, artifact sync/share, gallery. Raw 600 → **~185m**.
- M6 Polish/release: installers Win/Mac/Linux, updater, signing/notarization, docs, benchmarks. Raw 600 → **~185m**.
Total adjusted ~1,670m agent-work (parallelizable; wall-clock far less with subagents).

## Research plan (next, beyond 2-min sprint)
Benchmark ManimCE vs ManimGL vs prototype IR renderer on same scene; spike WebGPU-in-Tauri per OS; spike Pyodide startup+package fit; LLM IR validity eval across providers (20 prompts); KaTeX vs TeX fidelity check. Each: hypothesis, prediction, actual, variance (kanban).
