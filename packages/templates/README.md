# @manimize/templates

The closed, typed template vocabulary the LLM composes from. Each template
is a pure, deterministic function `(params, t) → SceneIR`
(`@manimize/ir/frame`): same params + t + seed ⇒ identical IR.

## API surface

- `Template { id, title, description, params: ParamDef[] (sliders),
  duration, loop, texLabels(params): string[] (KaTeX),
  createScene(params, t): SceneIR }`
- Registry: `templates`, `templateIds`, `getTemplate(id)`,
  `findTemplate(id)`.
- `resolveParams(defs, input)` — defaults + clamping at the trust boundary
  (junk/NaN/extreme LLM values become safe numbers); `defaultParams`.
- `defineTemplate(spec)` factory for new templates.
- Pure domain math (`src/math.ts`): numeric derivative/integral, RK4
  pendulum (+ single-pass trail states, period), projectile, two-source
  wave interference, swirl vector field, seeded values, bubble-sort trace,
  binary-search trace. All unit-tested.

## The 10 templates

| id                    | params (sliders)                  | shows                                      |
| --------------------- | --------------------------------- | ------------------------------------------ |
| `function-plot`       | a, b, c                           | a·sin(bx+c), reveal sweep                  |
| `derivative-tangent`  | x0, sweep                         | tangent to x³/3−x, f′(x₀)                  |
| `integral-area`       | a, b, n                           | Riemann bars + fill → ∫                    |
| `vector-field`        | strength, radial, particles       | swirl field + advected tracers             |
| `pendulum`            | length, gravity, angle, damping   | nonlinear RK4, trail, T=2π√(L/g)           |
| `projectile`          | v0, angle, gravity                | trajectory, velocity vector, range         |
| `wave-interference`   | separation, wavelength, amplitude | two-source fringe field                    |
| `sorting-bars`        | n, seed                           | bubble-sort trace, compare/swap highlight  |
| `binary-search`       | n, targetIndex                    | lo/mid/hi window, O(log₂n)                 |
| `matrix-transform-3d` | rotY, rotX, scaleX, shear         | cube+basis morph under M (Three.js, orbit) |

Every scene embeds its `params` + `timeline`, carries ≥1 `tex` node, and
marks axes/curves `layer:"static"` where they don't move, so the Canvas2D
static-layer cache actually hits during playback.

## Verify

```sh
bun install && bun run typecheck && bun run test   # tsc strict + vitest
```

Note: depends on `@manimize/renderer` via `file:../renderer` for standalone
verification; coordinator should switch to `workspace:*` when merging into
the scaffold's workspace. tsconfig `paths` + vitest alias already map the
package name to `../renderer/src`.
