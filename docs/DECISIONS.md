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
