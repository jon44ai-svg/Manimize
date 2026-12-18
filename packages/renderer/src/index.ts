import type { Scene, Vec3 } from "@manimize/ir";

/**
 * Renderer port. Adapters (M1+): WebGPU/Three.js + Canvas2D for interactive
 * preview, Python/Manim escape hatch, wgpu headless for batch export.
 * The UI and export pipeline depend only on this interface.
 */
export interface CameraState {
  position: Vec3;
  target: Vec3;
  fovDegrees: number;
}

export interface RenderState {
  /** Seconds into the scene timeline. */
  time: number;
  /** Current slider values by parameter id. */
  params: Readonly<Record<string, number>>;
  camera: CameraState;
}

export const DEFAULT_CAMERA: CameraState = {
  position: [0, 0, 10],
  target: [0, 0, 0],
  fovDegrees: 50,
};

export interface Renderer {
  readonly kind: string;
  mount(canvas: HTMLCanvasElement): void;
  render(scene: Scene, state: RenderState): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

/** M0 stub: records the last frame instead of drawing. Proves the port wiring. */
export class StubRenderer implements Renderer {
  readonly kind = "stub";
  lastScene: Scene | undefined;
  lastState: RenderState | undefined;
  frameCount = 0;
  #canvas: HTMLCanvasElement | undefined;

  mount(canvas: HTMLCanvasElement): void {
    this.#canvas = canvas;
  }

  render(scene: Scene, state: RenderState): void {
    this.lastScene = scene;
    this.lastState = state;
    this.frameCount += 1;
    const ctx = this.#canvas?.getContext("2d");
    if (ctx !== null && ctx !== undefined && this.#canvas !== undefined) {
      ctx.fillStyle = scene.background;
      ctx.fillRect(0, 0, this.#canvas.width, this.#canvas.height);
    }
  }

  resize(width: number, height: number): void {
    if (this.#canvas !== undefined) {
      this.#canvas.width = width;
      this.#canvas.height = height;
    }
  }

  dispose(): void {
    this.#canvas = undefined;
  }
}

export function createStubRenderer(): StubRenderer {
  return new StubRenderer();
}
