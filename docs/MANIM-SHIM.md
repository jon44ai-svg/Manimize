# Manim shim — Python escape hatch (M4 stream B)

Jo approved 2026-12-19: **shim subset, not real Manim.** Real Manim needs
Cairo/ffmpeg/TeX and per-frame Python; it cannot run in the browser, on the
phone, or on GitHub Pages, and its output (video) kills sliders/interactivity.
Instead, LLM/user Python written against a Manim-like API compiles **once** to
Scene IR v1 inside a sandbox (stream A: Pyodide worker first, 5s cap,
default-deny — docs/SANDBOXING.md). The IR stays the artifact: reproducible,
shareable, slider-bound. Real Manim remains a possible future desktop-sidecar
export, not the core path.

## Architecture

- `packages/manim-shim` (`@manimize/manim-shim`)
  - `MANIM_SHIM_SOURCE` — the Python shim as a TS string (lint-sized chunks in
    `src/shim/`). Exec in a fresh namespace, then call
    `__manimize_run__(code)` → JSON envelope string
    `{ok:true, scene}` | `{ok:false, error:{kind, message, feature,
    alternatives, traceback}}`. Error kinds: `unsupported`, `syntax`,
    `runtime`, `no-scene` (shim) + `invalid-scene`, `timeout`, `sandbox`
    (TS layer).
  - `PythonSandboxPort` (`src/port.ts`) — the seam stream A implements.
    Runner contract: isolated env (no keys/env/network), exec shim, call
    `__manimize_run__`, return its string verbatim, enforce timeout/abort,
    never throw for user-code failures. All semantics live in the shim; the
    runner is a dumb executor.
  - `runPythonScene(port, code, opts)` — parses the envelope, re-validates
    the scene against `@manimize/ir` (never trust the sandbox), caps code
    (20k chars) / envelope (512kB) / stdout. Never throws.
  - `createMockPythonSandbox(steps)` — scripted port for tests/UI dev.
  - `MANIM_SHIM_PROMPT_SUMMARY` — LLM prompt text, single source of truth.
- `packages/llm` pipeline: envelope kind `python {code, note}`.
  `GenerationInput.pythonSandbox: PythonSandboxPort | null` — null disables:
  system prompt and structured-output schema never advertise the kind, and a
  stray python envelope becomes a repair issue ("unavailable… reply with a
  scene envelope"). With a runner, code executes after envelope validation;
  shim/sandbox/cap failures become `ValidationIssue`s feeding the existing
  repair loop (structured alternatives included). Result/event carry
  `PythonTurnInfo {code, status: ok|error|unavailable, message, durationMs}`,
  preserved even when repair falls back to a scene envelope.
- `apps/web`: `PythonCodeCard` on the chat turn (status summary, structured
  error, scrollable code), live status text from python events, code+status
  persisted with the message. Runner wired in `runGeneration.ts` via
  `apps/web/src/chat/pythonSandbox.ts` (M4 integration): shim source runs
  as sandbox `setupCode`, user code execs with restricted builtins,
  fake manim/numpy served by the restricted importer.

## How mapping works

`construct()` runs once against recording mobjects. `play()` advances a clock
and records timeline tracks (IR tracks animate `opacity`,
`transform.position.x|y|z`, `transform.scale.x|y|z`, circle `radius`).
Mobjects not added/played are excluded, like Manim. Groups expand to leaves
for animation (the frame adapter ignores group transforms). Axes data→world
affine map rides on the node transform, so `axes.plot` needs no IR axes link.
Plot lambdas are **traced symbolically**: `lambda x: sin(freq.get_value()*x)`
becomes expression `sin((freq * x))`. Use shim `sin/cos/exp/log/sqrt` or
`np.sin`; `math.sin` cannot trace and refuses with guidance.

Sliders: `ValueTracker(value, name=, label=, min=, max=, step=)` (extension
kwargs) becomes an IR parameter **only where IR has a numeric slot**: inside a
plot expression, `Circle(radius=tracker)`, `Text/MathTex(font_size=tracker)`.
`always_redraw(fn)` evaluates `fn()` once; tracker references inside become
those bindings. Slider-bound positions and `tracker.animate.set_value` have
no IR equivalent and raise `UnsupportedError` with alternatives.

## Coverage

### Supported

| Manim | IR mapping |
|---|---|
| `Scene` subclass + `construct`, `add/remove/clear/wait/pause/play(run_time=)` | timeline clock, nodes, tracks |
| `Create`, `ShowCreation`, `Write`, `FadeIn(shift=)`, `FadeOut(shift=)`, `Uncreate`, `GrowFromCenter`, `Indicate` | opacity (+scale/position) tracks |
| `Transform`, `ReplacementTransform`, `FadeTransform` | move/scale + crossfade tracks |
| `LaggedStart`, `AnimationGroup`, `Succession`, `Wait`, `rate_func` names | track offsets, easing map |
| `mob.animate.shift/move_to/scale/set_opacity` | position/scale/opacity tracks |
| `Axes(x_range, y_range, x_length, y_length, x_label, y_label)`, `get_axis_labels`, `c2p` | `axes` node + affine transform |
| `axes.plot(fn or "expr", x_range)`, `get_graph`, `FunctionGraph` | `plot` node, traced expression |
| `Circle`, `Dot`, `Square`, `Rectangle`, `Polygon`, `Triangle`, `RegularPolygon`, `Line`, `Arrow`, `Vector` | `circle`/`line`/`vector` nodes |
| `Text`, `MathTex`, `Tex`, `Title` | `text`/`tex` nodes (KaTeX at render) |
| `VGroup`/`Group` (iterable), `Cross`, `Underline` | `group` node + leaves |
| `ValueTracker` + `always_redraw` | slider parameter (slots above) |
| `shift/move_to/next_to/to_edge/to_corner/scale/rotate(z)/set_color/set_fill/set_stroke/set_opacity/copy`, `RIGHT*2`, `LEFT+UP`, colors | transform/style |
| `from manim import *`, pre-imported names, `np.*` trig, `math` numeric | fake `manim` module |
| Loops/comprehensions building mobjects | plain Python in the sandbox |

### Partial (approximated, documented in shim docstrings)

| Manim | Approximation |
|---|---|
| `Create`/`Write` draw-on reveal | fade + slight grow (no stroke-reveal track) |
| `Transform` shape morph | move/scale + crossfade (no path morph) |
| `Indicate` colour flash | scale pulse only |
| `Ellipse` | circle under non-uniform scale (frame uses x-scale) |
| `Arc`, `ParametricFunction` | sampled polyline (32/64 segments) |
| `DashedLine` | solid line |
| `NumberPlane` | axes node, no grid |
| `DecimalNumber`/`Integer` | static text of initial value, no live update |
| `mob.animate.move_to` on a group | per-leaf target (offsets not preserved) |
| Plain mutation after `add()` | step keyframes at the scene clock |
| `Axes` defaults | shim defaults `[-5,5]×[-3,3]`, 10×6 world units (not Manim's) |
| `font_size=48` | `fontSize = font_size/96` world units |
| Scene `title`/`background` attrs | extension; title defaults from class name |

### Unsupported (structured `UnsupportedError` + alternatives)

3D (`Surface`, `ThreeDAxes`, `Sphere`, `Cube`), `ImageMobject`, `SVGMobject`,
`Table`, `Matrix` (use `MathTex` bmatrix), `Brace`, `Annulus`, `Sector`,
`NumberLine` (use `Axes`), `Code`, `Paragraph`, `MarkupText`, `Variable`,
`BarChart`, `ImplicitFunction`; animations `Rotate` (static `mob.rotate` or
Transform), `MoveAlongPath`, `ApplyMethod`, `Homotopy`, `Flash`,
`Circumscribe`; `add_updater`, `become`, `apply_function`, `animate.set_color`,
`animate.rotate`; unknown `manim.*` names and unknown kwargs; slider-bound
positions; `tracker.animate.set_value`; symbolic expressions in non-slot
positions. Every refusal names alternatives, and the repair loop feeds them
back to the model verbatim.

## Limits

Code ≤20k chars, sandbox run ≤5s (Jo-approved cap), envelope ≤512kB, then the
usual generation caps (nodes/tracks/parameters/duration/expression) apply to
the compiled scene exactly as to a scene envelope. Deterministic: same code →
same IR (ids are creation-ordered, floats rounded to 6dp).

## Tests

- `packages/manim-shim/src/shim-golden.test.ts` — shim under CPython3 →
  IR → Zod `validateScene`; slider plot, Transform/LaggedStart loop bars,
  radius binding, determinism, structured errors. Skips only without python3.
- `run-python.test.ts` — envelope parsing, invalid-scene rejection, caps.
- `packages/llm/.../python-routing.test.ts` — execution, repair on shim
  error, unavailable fallback, prompt/schema gating.
- `apps/web/.../pythonNormalize.test.ts` — outcome/event/storage round-trip.
