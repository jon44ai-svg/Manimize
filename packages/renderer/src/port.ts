import type { ParamValues, SceneIR } from "@manimize/ir/frame";

/**
 * Renderer port (ports/adapters seam). Canvas2D and Three.js adapters
 * implement this today; Python/Manim sidecar and wgpu headless export are
 * future adapters behind the same interface (docs/PLAN.md).
 *
 * Contract:
 * - `mount` once, `setScene` whenever the IR changes (param slider, patch),
 *   `render(t)` per frame. Renderers must not mutate the scene.
 * - `t` is seconds within scene.timeline.duration; out-of-range is clamped
 *   by the clock, renderers may assume 0 ≤ t ≤ duration.
 * - `params` is informational (templates already baked params into nodes);
 *   adapters may ignore it. It exists so a future adapter that evaluates
 *   parametric nodes directly has the values without a scene rebuild.
 */
export interface RenderStats {
  readonly fps: number;
  readonly p95FrameMs: number;
  readonly framesRendered: number;
  /** Frames where the static layer was redrawn vs composited from cache. */
  readonly staticRedraws: number;
  readonly staticCacheHits: number;
  readonly backend: string;
}

export interface RendererPort {
  readonly kind: "canvas2d" | "three" | (string & {});
  mount(canvas: HTMLCanvasElement): void;
  setScene(scene: SceneIR): void;
  render(t: number, params?: ParamValues): void;
  resize(cssWidth: number, cssHeight: number, devicePixelRatio?: number): void;
  stats(): RenderStats;
  dispose(): void;
}

/** Frame kinds the Three adapter draws. Mirrors NODE_KINDS_3D in
 *  @manimize/ir/frame (kept local so this module stays runtime-free of
 *  the IR package; a renderer test asserts the two agree). */
export const NODE_KINDS_3D: ReadonlySet<string> = new Set([
  "grid3d",
  "cube3d",
  "axes3d",
  "surface3d",
  "points3d",
  "line3d",
  "vector3d",
  "curve3d",
  "solid3d",
]);

/** Pick an adapter for a scene: any 3D node → Three, else Canvas2D.
 *  Adapters are injected so this module stays free of three.js imports
 *  (keeps the 2D path's bundle / startup light). Mixed 2D+3D scenes
 *  composite Three under the Canvas2D overlay (docs/3D-COLOR.md). */
export function sceneNeeds3d(scene: SceneIR): boolean {
  return scene.nodes.some((n) => NODE_KINDS_3D.has(n.kind));
}
