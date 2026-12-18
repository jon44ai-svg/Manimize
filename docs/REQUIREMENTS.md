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
