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
