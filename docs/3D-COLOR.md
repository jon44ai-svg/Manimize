# 3D rendering + color (wave 4, stream B)

Authoring IR gains 3D nodes, named palettes/colormaps and a baked
camera. Everything is additive and optional: IR version stays 1, absent
fields stay absent after parsing, and pre-wave-4 scenes hash
byte-identically (golden hash test against base `f4ee5dc`).

## Authoring interface (frozen names)

Scene-level, all optional:

| Field | Type | Absent means |
|---|---|---|
| `palette` | `"default" \| "viridis" \| "plasma" \| "colorblind" \| "mono"` | `"default"` |
| `background` | color string (existing field) | `"#000000"` (existing default) |
| `camera3d` | `{ azimuthDeg, elevationDeg, distance, target? }` | renderer default orbit |

`azimuthDeg` is around +z from +x toward +y; `elevationDeg` is above
the xy-plane (-90..90); `distance` is world units from `target`
(default origin). Palette does **not** rewrite `background`; set
`background` to the palette's tested background (below) for the tested
text pairing.

Per-node, all optional: `color` — a palette token (`primary`,
`secondary`, `accent`, `danger`, `muted`, `foreground`) or a literal
`#rgb`/`#rrggbb`. Explicit `style.stroke`/`style.fill` win per channel;
`color` fills whichever is absent.

New node kinds (math coordinates: x right, y depth, **z up**):

| Kind | Fields |
|---|---|
| `axes3d` | `xRange`, `yRange`, `zRange`, `xLabel?`, `yLabel?`, `zLabel?`, `grid?` |
| `surface3d` | `expression` (z=f(x,y); x, y, params), `xDomain`, `yDomain`, `samples?` (count or `[nx,ny]`), `colormap?`, `wireframe?` |
| `points3d` | `points` (Vec3[]), `values?`, `colormap?`, `radius?` |
| `line3d` | `points` (Vec3[], ≥2) |
| `vector3d` | `from?` (default origin), `to`, `label?` |
| `curve3d` | `xExpression`, `yExpression`, `zExpression` (t, params), `domain`, `samples?` |
| `solid3d` | `shape` (`sphere\|box\|cone\|cylinder`), `center?`, `radius?`, `height?`, `size?`, `wireframe?` |

Notes: curve `t` is the curve parameter, not timeline time. Solid
`size` is box dimensions (`[dx,dy,dz]` or one uniform edge) and a
fallback radius for sphere/cone/cylinder when `radius` is absent;
defaults radius 1, height 2, size [1,1,1]. `colormap` is the palette
enum; absent on a surface it means the scene palette's ramp, gradient
by height. On `points3d`, gradient is by `values[i]` (length must
match `points`).

Validation: Zod schema (caps, enums, hex/token color) plus semantic
checks with issue codes `bad_range` (min ≥ max, non-positive size),
`bad_expression` (unparseable or identifier outside x/y, t, declared
params), `cap_exceeded` (surface vertex budget), `length_mismatch`
(points/values). Caps live in `IR_LIMITS`
(`packages/ir/src/limits.ts`): surface default 64×64, max 128/axis,
16 641 vertices; points3d/line3d ≤ 10 000; curve samples default 256,
max 2 048; solid segments 32. Defaults are Mali-G68-conscious; the
adapter re-samples per animation frame, so defaults matter more than
caps.

## Palettes and colormaps

One name picks categorical tokens **and** the sequential ramp used as
its colormap (`packages/ir/src/palettes.ts`, math in `color.ts`:
`resolveColor`, `colormapColor`, `contrastRatio`,
`relativeLuminance`).

| Palette | primary | secondary | accent | Ramp |
|---|---|---|---|---|
| default | `#58c4dd` | `#83c167` | `#ffff00` | blue→green→yellow |
| viridis | `#21918c` | `#5ec962` | `#fde725` | matplotlib viridis stops |
| plasma | `#cc4778` | `#f89540` | `#f0f921` | matplotlib plasma stops |
| colorblind | `#56b4e9` | `#e69f00` | `#00c08a` | cividis-like blue→gray→yellow |
| mono | `#f5f5f5` | `#c9c9c9` | `#a3a3a3` | grayscale |

Tested guarantees (`color.test.ts`): every palette
foreground/background pair clears WCAG AA 4.5:1 (background `#0f1115`,
foreground `#e8eaf0`; mono `#101010`/`#f5f5f5`), every categorical
token clears 3:1 (WCAG non-text) on its background, and every ramp is
luminance-monotonic. `colorblind` uses Okabe–Ito hues brightened for
the dark stage; blue/orange/green stay separable under
deuteranopia/protanopia and `danger` is pink-purple (`#cc79a7`) so it
cannot merge with the orange secondary. In `mono`, meaning must ride
on labels/shape, not hue.

## Frame IR + adapter

`sceneToFrame` samples 3D nodes into concrete frame geometry
(`packages/ir/src/frame-3d.ts`): surface grid points/values with
`null` holes for non-finite samples, curve polyline points, resolved
hex colors, palette + camera3d passed through only when present.
Transform position/scale apply per axis (rotation still not applied,
as in 2D). Sampling is pure: same scene + params + t ⇒ identical
frame. A 3D-only scene takes its 2D overlay bounds from `axes3d`
x/y ranges.

Legacy `grid3d`/`cube3d` keep their original Three-native y-up
meaning (matrix-transform-3d); all wave-4 kinds, including
`vector3d`, are math z-up. The renderer maps math (x,y,z) → Three
(x,z,-y).

## Renderer

`ThreeRenderer` (`@manimize/renderer/three`) draws every 3D kind:
vertex-colored surface mesh (hole-skipping triangulation, optional
wireframe overlay), tube for `curve3d` (WebGL lines are 1px),
attenuated points, arrows, solids, axes with floor grid and projected
sprite labels, hemisphere + directional lighting. Geometries,
materials and label textures are disposed on `setScene`/`dispose`.

Gestures: one-pointer drag orbits, pinch zooms, two-pointer drag and
shift/right/middle-drag pan, wheel zooms; `touch-action: none` on
mount so pinch does not scroll the page.

Camera determinism: `scene.camera3d` applies when it **changes**
(first `setScene` or a new baked view), so interactive orbit survives
per-frame `setScene` calls with the same camera, while a fresh export
renderer renders exactly the baked view. Export therefore ignores
interactive orbit unless the host bakes it: `renderer.currentCamera3d()`
(or `camera3dFromOrbit(orbit)`) returns the current view as IR;
`renderer.applySceneCamera()` resets to the baked view.

**Mixed 2D+3D scenes** composite: Three layer underneath, Canvas2D
overlay on top (tex/text/2D nodes). Export already does exactly this
(`ExportFrameRenderer`); Canvas2D ignores 3D kinds and Three ignores
2D kinds, so neither pass double-draws. Rejecting mixed scenes was
rejected: labels over a surface are the common case. Coordinator note:
the interactive template stage currently picks a single adapter via
`sceneNeeds3d`, so in mixed template scenes the 2D overlay (tex
labels) is not drawn interactively until the shell composites both —
export is already correct.

## Templates

`surface-3d` (z = A·sin(ωx−t)·cos(ωy), viridis, resolution slider
16–64) and `helix-3d` (parametric tube + moving point + tangent
vector, colorblind palette) are in the registry after
`matrix-transform-3d`; the gallery picks them up via `templates`.

## Limits / unverified

- No pixel-probe test: vitest runs headless without a GL context, so
  renderer tests assert geometry math (counts, normals, colors),
  orbit/camera round-trips and camera-apply semantics instead.
  On-device visual/perf verification (realme, Mali-G68) is still
  outstanding.
- `line3d` is a 1px WebGL line; use `curve3d` (tube) for emphasis.
- Per-item point radius is carried in frame IR but `PointsMaterial`
  has one size; the node-level `radius` wins.
- Axis tick numbers are not drawn (axis name labels only).
- Frame zod now requires finite numbers (JSON input already implied
  this) and caps 3D arrays at the same `IR_LIMITS`.
