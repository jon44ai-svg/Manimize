# Manimize

manim + minimize + oxidize. Cross-platform app/website: chat with an LLM (BYOK API tokens) that writes Python or JSON rendering artifacts for physics/3D simulations and explanations of math, physics, and CS concepts — 3Blue1Brown style, interactive (orbit, parameter sliders), fast and reproducible by design (templates/classes + JSON scene IR + GPU + caching).

Status: M0 scaffold (2026-12-18) — bun-workspace monorepo, scene IR v1, web shell, Tauri skeleton.
Start: docs/PLAN.md · docs/RESEARCH.md · docs/DECISIONS.md

## Layout

- `packages/ir` — versioned scene IR (Zod schema, validator, stable hash). The artifact.
- `packages/renderer` — renderer port + stub adapter (M1: WebGPU/Three + Canvas2D).
- `packages/templates` — typed template library (stub; M1 adds axes/plot/vector/…).
- `apps/web` — Vite + React 19 + TanStack Router/Store; gallery shell. Same frontend as desktop.
- `apps/desktop` — Tauri v2 skeleton (see its README; needs cargo + platform prerequisites).

## Commands (bun)

```sh
bun install
bun run dev        # web dev server
bun run check      # oxlint + oxfmt --check + strict typecheck
bun run test       # Vitest unit tests
bun run build      # packages + web production build
bun run test:e2e   # Playwright smoke test (reuses Puppeteer's Chrome)
```
