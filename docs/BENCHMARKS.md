# Benchmarks

## 2026-12-18 — M1 templates, headless frame cost (`bun run bench`)

Method: `scripts/bench.ts`, 300 frames + 30 warmup per template at 960×540,
default params, t swept across each template's duration. Per frame:
pure `(params, t) -> SceneIR` sampling + Canvas2D draw-call issue into a
no-op context (static layer composited from cache as in the browser).
**JS frame cost only** — GPU rasterization/compositing excluded (in-browser
fps is on the stage meter). `matrix-transform-3d` is scene-build only (no
headless GL). Environment: Muse VM (shared CPU), bun 1.4.4. Budget:
p95 ≤ 16.7ms (60fps preview target, docs/OPTIMIZATION.md). SHA-256 frame
checksums are in the `--json` output and verify deterministic sampling.

| template | mode | avg nodes | mean ms | p50 ms | p95 ms | p99 ms | max ms |
|---|---|---:|---:|---:|---:|---:|---:|
| function-plot | canvas2d-draw | 4 | 0.051 | 0.034 | 0.100 | 0.232 | 1.020 |
| derivative-tangent | canvas2d-draw | 7 | 0.258 | 0.157 | 0.340 | 0.974 | 20.489 |
| integral-area | canvas2d-draw | 6 | 0.259 | 0.226 | 0.408 | 0.748 | 1.462 |
| vector-field | canvas2d-draw | 91 | 1.283 | 1.262 | 2.061 | 2.211 | 3.121 |
| pendulum | canvas2d-draw | 8 | 0.186 | 0.180 | 0.284 | 0.314 | 0.835 |
| projectile | canvas2d-draw | 7 | 0.211 | 0.155 | 0.251 | 0.819 | 9.942 |
| wave-interference | canvas2d-draw | 5 | 0.437 | 0.413 | 0.495 | 1.064 | 1.929 |
| sorting-bars | canvas2d-draw | 3 | 0.026 | 0.022 | 0.040 | 0.067 | 0.814 |
| binary-search | canvas2d-draw | 6 | 0.021 | 0.016 | 0.035 | 0.055 | 0.760 |
| matrix-transform-3d | scene-build-only | 4 | 0.012 | 0.008 | 0.024 | 0.116 | 0.262 |

All 10 templates are within budget at p95; worst is `vector-field`
(p95 ≈ 2.1ms, 91 nodes). Occasional max spikes (GC/JIT on a shared VM)
do not affect p95. Re-run: `bun run bench` (add `-- --json` via
`bun scripts/bench.ts --json` for machine-readable output after building).
