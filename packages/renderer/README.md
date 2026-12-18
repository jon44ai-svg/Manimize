# @manimize/renderer

Renderer port + adapters for the frame IR (`@manimize/ir/frame` — the
sampled layer of the canonical IR package; authoring scenes reach it via
`sceneToFrame` in `@manimize/ir`). Workspace package: deps are
`workspace:*`, the only lockfile is the repo-root `bun.lock`.

## API surface

- **IR** (`@manimize/ir/frame`): `SceneIR` v1 — versioned JSON, discriminated-union
  nodes: `axes | plot | line | vector | point | circle | particles | bars |
  text | tex | grid3d | cube3d | vector3d`. `ParamDef` (slider), `Timeline`,
  `Bounds`, `Style`, `layer: "static" | "dynamic"`. Zod: `frameSceneSchema`,
  `parseFrameScene(untrusted)`, `isFrameScene`. No functions in the IR — templates
  sample into points, so renderers never evaluate LLM code.
- **Port** (`src/port.ts`): `RendererPort { kind, mount(canvas), setScene,
  render(t, params?), resize(w,h,dpr?), stats(), dispose() }`,
  `RenderStats`, `sceneNeeds3d(scene)` for adapter selection.
- **Canvas2D** (`src/canvas2d.ts`): `Canvas2dRenderer`. World units y-up,
  uniform scale. Static nodes + background render once into an offscreen
  layer keyed by content hash + size (`src/cache.ts`); frames composite it
  and draw only dynamic nodes. Structural canvas types → testable headless.
- **Three** (`src/three.ts`, import via `@manimize/renderer/three` so 2D
  consumers don't bundle three.js): `ThreeRenderer`, WebGL2 baseline,
  optional WebGPU attempt (`preferWebGPU`, silent fallback), drag-orbit +
  wheel-zoom (`orbit`, `orbitCameraPosition`), cube/basis-vector rendering
  with identity→M interpolation by node `progress`.
- **Clock** (`src/clock.ts`): `PlaybackClock` — play/pause/seek/speed/loop,
  `tick(rAFms)` interactive (clamps >250ms gaps), `advance(dt)` for
  deterministic fixed-timestep export.
- **FPS** (`src/fps.ts`): `FpsMeter` — EMA fps, mean + p95 frame ms.
- **Cache** (`src/cache.ts`): `stableStringify`, `hashString` (FNV-1a),
  `staticLayerKey`, `LruCache`.
- **TeX** (`src/tex.ts`): `texToHtml` (KaTeX, LRU-cached by hash,
  `throwOnError:false`; host supplies KaTeX CSS/fonts), `texToPlainText`
  fallback used by Canvas2D `tex` nodes.
- **Math** (`src/math.ts`): clamp/lerp/ease, Mat3 ops + rotations,
  `interpolateFromIdentity`, seeded `mulberry32`, `sampleFunction`.

## Integration sketch

```ts
import { Canvas2dRenderer, PlaybackClock, sceneNeeds3d } from "@manimize/renderer";
import { ThreeRenderer } from "@manimize/renderer/three";
import { getTemplate } from "@manimize/templates";

const tpl = getTemplate("pendulum");
const clock = new PlaybackClock(tpl.duration, tpl.loop);
const renderer = sceneNeeds3d(tpl.createScene({}, 0))
  ? new ThreeRenderer()
  : new Canvas2dRenderer();
renderer.mount(canvas);
renderer.resize(w, h, devicePixelRatio);
clock.play();
const frame = (now: number) => {
  const t = clock.tick(now);
  renderer.setScene(tpl.createScene(params, t)); // params from sliders
  renderer.render(t, params);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
```

Known prototype limits: Canvas2D `tex` is a serif plain-text fallback
(real typesetting = DOM overlay via `texToHtml`, or export rasterization);
Three adapter ignores 2D nodes (shell composites or picks one adapter);
static-layer cache is whole-layer (no dirty-rect/tiles yet).

## Verify

```sh
bun install && bun run check && bun run test   # from repo root
```
