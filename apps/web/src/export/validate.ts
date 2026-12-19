import { EXPORT_LIMITS } from "./config";
import { ExportError, type ExportFrameSource, type ExportSettings } from "./types";

/** Settings after caps are applied: the exact pixels/fps that encode. */
export interface ResolvedExportPlan {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly frameCount: number;
  readonly transparentBackground: boolean;
}

export const EPSILON = 1e-9;

export function unsupported(message: string): ExportError {
  return new ExportError("unsupported", message);
}

export function tooLarge(message: string): ExportError {
  return new ExportError("too-large", message);
}

export function validateSource(source: ExportFrameSource): void {
  if (!Number.isFinite(source.durationSeconds) || source.durationSeconds <= 0) {
    throw unsupported(`Scene duration must be positive, got ${source.durationSeconds}s.`);
  }
  if (source.sceneHash.length === 0) throw unsupported("Scene hash is empty.");
  if (!Number.isInteger(source.seed) || source.seed < 0) {
    throw unsupported(`Scene seed must be a non-negative integer, got ${source.seed}.`);
  }
}

export function validateDimensions(settings: ExportSettings): void {
  const { width, height } = settings;
  for (const [name, value] of [
    ["width", width],
    ["height", height],
  ] as const) {
    if (!Number.isInteger(value) || value < EXPORT_LIMITS.minDimension) {
      throw unsupported(
        `Export ${name} must be an integer ≥ ${EXPORT_LIMITS.minDimension}px, got ${value}.`,
      );
    }
    if (value > EXPORT_LIMITS.maxDimension) {
      throw tooLarge(`Export ${name} ${value}px exceeds the ${EXPORT_LIMITS.maxDimension}px cap.`);
    }
  }
  if (width * height > EXPORT_LIMITS.maxPixels) {
    throw tooLarge(
      `Export frame ${width}×${height} exceeds the ${EXPORT_LIMITS.maxPixels}px area cap.`,
    );
  }
  if (settings.format === "mp4" && (width % 2 !== 0 || height % 2 !== 0)) {
    throw unsupported(`MP4 (H.264) needs even dimensions, got ${width}×${height}.`);
  }
}

export function validateFpsAndTrim(source: ExportFrameSource, settings: ExportSettings): void {
  const { fps, trimStartSeconds: start, trimEndSeconds: end } = settings;
  if (!Number.isInteger(fps) || fps < EXPORT_LIMITS.minFps || fps > EXPORT_LIMITS.maxFps) {
    throw unsupported(
      `Export fps must be an integer in ${EXPORT_LIMITS.minFps}..${EXPORT_LIMITS.maxFps}, got ${fps}.`,
    );
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    throw unsupported(`Export trim must satisfy 0 ≤ start < end, got ${start}..${end}s.`);
  }
  if (end > source.durationSeconds + EPSILON) {
    throw unsupported(
      `Export trim end ${end}s is past the scene duration ${source.durationSeconds}s.`,
    );
  }
  if (end - start > EXPORT_LIMITS.maxDurationSeconds) {
    throw tooLarge(
      `Export trim ${(end - start).toFixed(1)}s exceeds the ${EXPORT_LIMITS.maxDurationSeconds}s cap.`,
    );
  }
}

/** Frames at t = trimStart + i/fps while t < trimEnd. */
export function frameCountFor(settings: ExportSettings, fps: number): number {
  const spanSeconds = settings.trimEndSeconds - settings.trimStartSeconds;
  return Math.max(1, Math.ceil(spanSeconds * fps - EPSILON));
}

export function frameTimeAt(settings: ExportSettings, fps: number, frameIndex: number): number {
  return settings.trimStartSeconds + frameIndex / fps;
}
