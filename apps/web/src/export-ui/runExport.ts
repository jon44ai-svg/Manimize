import type {
  EncoderModule,
  ExportFrameSource,
  ExportProgress,
  ExportResult,
  ExportSettings,
  ExportSupport,
} from "./types";

/**
 * The one seam to Stream E's encoder (`apps/web/src/export/index.ts`,
 * frozen M3 contract). Loaded dynamically so the panel renders — and
 * reports the engine as unavailable — even where the encoder module is
 * absent or fails to load. Integration: coordinator merges the encoder
 * first, then this UI; the EncoderModule shape in types.ts must match
 * its exports (exportScene / exportPngStill / probeExportSupport).
 */

let encoderPromise: Promise<EncoderModule> | null = null;

function loadEncoder(): Promise<EncoderModule> {
  encoderPromise ??= import("../export/index");
  return encoderPromise;
}

/** Support probe; null when the encoder cannot load at all. */
export async function probeSupport(): Promise<ExportSupport | null> {
  try {
    const encoder = await loadEncoder();
    return await encoder.probeExportSupport();
  } catch {
    encoderPromise = null;
    return null;
  }
}

export interface RunExportRequest {
  readonly source: ExportFrameSource;
  readonly settings: ExportSettings;
  /** PNG stills sample this stage time; ignored for video/GIF. */
  readonly pngAtSeconds: number;
  readonly signal: AbortSignal;
  onProgress(progress: ExportProgress): void;
}

export async function runExport(request: RunExportRequest): Promise<ExportResult> {
  const encoder = await loadEncoder();
  const options = { signal: request.signal, onProgress: request.onProgress };
  if (request.settings.format === "png") {
    return encoder.exportPngStill(request.source, request.settings, request.pngAtSeconds, options);
  }
  return encoder.exportScene(request.source, request.settings, options);
}

/** Human message from an encoder failure (ExportError carries `code`). */
export function exportErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const code: unknown = Reflect.get(error, "code");
    return typeof code === "string" && code.length > 0
      ? `${error.message} (${code})`
      : error.message;
  }
  return "Export failed for an unknown reason.";
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
