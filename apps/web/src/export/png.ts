import { EXPORT_MIME_TYPES } from "./config";
import { ExportFrameRenderer, throwIfAborted } from "./render-frame";
import {
  ExportError,
  type ExportFrameSource,
  type ExportOptions,
  type ExportSettings,
} from "./types";
import type { ResolvedExportPlan } from "./validate";

/**
 * PNG still at an exact scene time, at settings.width×height × scale.
 * Transparent background honored (except 3D scenes, which throw
 * unsupported from the frame renderer rather than exporting blank).
 */
export async function encodePngStill(
  source: ExportFrameSource,
  plan: ResolvedExportPlan,
  atSeconds: number,
  options: ExportOptions,
): Promise<Blob> {
  throwIfAborted(options.signal);
  const renderer = new ExportFrameRenderer(plan.width, plan.height, plan.transparentBackground);
  try {
    options.onProgress({ phase: "rendering", framesDone: 0, framesTotal: 1 });
    await renderer.renderFrame(source.frameAt(atSeconds));
    throwIfAborted(options.signal);
    const blob = await canvasToPngBlob(renderer.canvas);
    options.onProgress({ phase: "encoding", framesDone: 1, framesTotal: 1 });
    return blob;
  } finally {
    renderer.dispose();
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new ExportError("encode-failed", "PNG encoding produced no data."));
      } else {
        resolve(blob);
      }
    }, EXPORT_MIME_TYPES.png);
  });
}

/** Settings copy whose trim collapses to the still instant (manifest). */
export function stillSettings(settings: ExportSettings, atSeconds: number): ExportSettings {
  return {
    ...settings,
    format: "png",
    trimStartSeconds: atSeconds,
    trimEndSeconds: atSeconds,
  };
}
