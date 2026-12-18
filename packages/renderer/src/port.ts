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

/** Pick an adapter for a scene: any 3D node → Three, else Canvas2D.
 *  Adapters are injected so this module stays free of three.js imports
 *  (keeps the 2D path's bundle / startup light). */
export function sceneNeeds3d(scene: SceneIR): boolean {
  return scene.nodes.some(
    (n) => n.kind === "grid3d" || n.kind === "cube3d" || n.kind === "vector3d",
  );
}
