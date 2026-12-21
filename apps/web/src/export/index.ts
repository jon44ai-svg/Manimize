import { encodeGif } from "./gif";
import { buildManifest, exportFilename, manifestToBlob } from "./manifest";
import { resolveExportPlan, resolvePngPlan } from "./plan";
import { encodePngStill, stillSettings } from "./png";
import { throwIfAborted } from "./render-frame";
import type { ExportFrameSource, ExportOptions, ExportResult, ExportSettings } from "./types";
import { encodeVideo } from "./video";
import type { ResolvedExportPlan } from "./validate";

export { EXPORT_LIMITS } from "./config";
export { probeExportSupport } from "./probe";
export {
  ExportError,
  type ExportErrorCode,
  type ExportFormat,
  type ExportFrameSource,
  type ExportManifest,
  type ExportOptions,
  type ExportProgress,
  type ExportResult,
  type ExportSettings,
  type ExportSupport,
} from "./types";

/**
 * Export a scene deterministically: frame i is sampled at
 * t = trimStartSeconds + i/fps and rendered offscreen at exact pixels.
 * Format "png" delegates to a still at trimStartSeconds. Progress phases
 * end with "done"; cancellation rejects with ExportError("cancelled").
 * See docs/EXPORT.md for caps, GIF downscaling and the fallback matrix.
 */
export async function exportScene(
  source: ExportFrameSource,
  settings: ExportSettings,
  options: ExportOptions,
): Promise<ExportResult> {
  if (settings.format === "png") {
    return exportPngStill(source, settings, settings.trimStartSeconds, options);
  }
  const plan = resolveExportPlan(source, settings);
  const manifest = buildManifest(source, settings, plan, new Date().toISOString());
  throwIfAborted(options.signal);
  options.onProgress({ phase: "rendering", framesDone: 0, framesTotal: plan.frameCount });
  const blob =
    settings.format === "gif"
      ? await encodeGif(source, settings, plan, options)
      : await encodeVideo(source, settings, plan, manifest, options);
  return finishResult(source, settings, plan, blob, manifest, options);
}

/** PNG still of the scene at `atSeconds` (frameCount 1 in the manifest). */
export async function exportPngStill(
  source: ExportFrameSource,
  settings: ExportSettings,
  atSeconds: number,
  options: ExportOptions,
): Promise<ExportResult> {
  const effective = stillSettings(settings, atSeconds);
  const plan = resolvePngPlan(source, effective, atSeconds);
  const manifest = buildManifest(source, effective, plan, new Date().toISOString());
  const blob = await encodePngStill(source, plan, atSeconds, options);
  return finishResult(source, effective, plan, blob, manifest, options);
}

function finishResult(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  blob: Blob,
  manifest: ExportResult["manifest"],
  options: ExportOptions,
): ExportResult {
  throwIfAborted(options.signal);
  options.onProgress({ phase: "done", framesDone: plan.frameCount, framesTotal: plan.frameCount });
  return {
    blob,
    filename: exportFilename(source.title, settings.format, manifest.exportedAtIso),
    manifest,
    manifestBlob: manifestToBlob(manifest),
  };
}
