import type { SceneIR } from "@manimize/ir/frame";
import { Canvas2dRenderer, sceneNeeds3d, type RendererPort } from "@manimize/renderer";
import { EXPORT_CONFIG } from "./config";
import { ExportError } from "./types";

/**
 * Deterministic frame renderer: draws one sampled SceneIR onto an
 * offscreen canvas at exact export pixels. 2D scenes go through
 * Canvas2dRenderer (drawTex on, so labels are baked in as the serif
 * fallback — KaTeX HTML cannot be rasterized into canvas; see
 * docs/EXPORT.md). Scenes with 3D nodes composite the Three adapter
 * underneath the 2D pass. No clock/random input: same scene, same pixels.
 */
export class ExportFrameRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly #ctx: CanvasRenderingContext2D;
  readonly #width: number;
  readonly #height: number;
  readonly #transparent: boolean;
  readonly #canvas2d: Canvas2dRenderer;
  #three: RendererPort | null = null;
  #threeCanvas: HTMLCanvasElement | null = null;

  constructor(width: number, height: number, transparent: boolean) {
    if (typeof document === "undefined") {
      throw new ExportError("unsupported", "Export rendering needs a browser canvas.");
    }
    this.#width = width;
    this.#height = height;
    this.#transparent = transparent;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    if (ctx === null) throw new ExportError("unsupported", "Canvas2D context unavailable.");
    this.#ctx = ctx;
    const padding = Math.max(
      1,
      Math.round(Math.min(width, height) * EXPORT_CONFIG.paddingFractionOfShortEdge),
    );
    this.#canvas2d = new Canvas2dRenderer({ drawTex: true, padding });
    this.#canvas2d.mount(this.canvas);
    this.#canvas2d.resize(width, height, 1);
  }

  async renderFrame(scene: SceneIR): Promise<HTMLCanvasElement> {
    const needs3d = sceneNeeds3d(scene);
    if (needs3d && this.#transparent) {
      throw new ExportError(
        "unsupported",
        "Transparent background is not supported for 3D scenes; export with an opaque background.",
      );
    }
    this.#ctx.clearRect(0, 0, this.#width, this.#height);
    if (needs3d) await this.#renderThreeUnderlay(scene);
    // Transparent export and the 3D underlay both need the 2D pass to
    // skip its background fill: a "transparent" fill is a canvas no-op,
    // leaving cleared/underlay pixels intact.
    const sceneFor2d =
      this.#transparent || needs3d ? { ...scene, background: "transparent" } : scene;
    this.#canvas2d.setScene(sceneFor2d);
    this.#canvas2d.render(0);
    return this.canvas;
  }

  /** Read back RGBA pixels (GIF path). Fresh buffer, safe to transfer. */
  readPixels(): Uint8ClampedArray {
    return this.#ctx.getImageData(0, 0, this.#width, this.#height).data;
  }

  dispose(): void {
    this.#canvas2d.dispose();
    this.#three?.dispose();
    this.#three = null;
    this.#threeCanvas = null;
  }

  async #renderThreeUnderlay(scene: SceneIR): Promise<void> {
    if (this.#three === null || this.#threeCanvas === null) {
      // Lazy import keeps three.js out of the 2D export path.
      const { ThreeRenderer } = await import("@manimize/renderer/three");
      this.#threeCanvas = document.createElement("canvas");
      this.#three = new ThreeRenderer();
      this.#three.mount(this.#threeCanvas);
      this.#three.resize(this.#width, this.#height, 1);
    }
    this.#three.setScene(scene);
    this.#three.render(0);
    // Same-task drawImage: the WebGL buffer is valid until compositing,
    // so no preserveDrawingBuffer is needed. Do not await between the
    // render above and this copy.
    this.#ctx.drawImage(this.#threeCanvas, 0, 0);
  }
}

/** Yield so progress UI paints and abort clicks land during long exports. */
export async function yieldToEventLoop(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new ExportError("cancelled", "Export cancelled.");
}
