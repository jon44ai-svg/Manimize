import { EXPORT_LIMITS } from "./config";
import type { ExportFrameSource, ExportSettings } from "./types";
import {
  EPSILON,
  frameCountFor,
  tooLarge,
  unsupported,
  validateDimensions,
  validateFpsAndTrim,
  validateSource,
  type ResolvedExportPlan,
} from "./validate";

/** Downscale (aspect preserved) to fit the GIF caps; settings are a max. */
function gifDimensions(settings: ExportSettings): { width: number; height: number } {
  const scale = Math.min(
    1,
    EXPORT_LIMITS.gifMaxWidth / settings.width,
    EXPORT_LIMITS.gifMaxHeight / settings.height,
    Math.sqrt(EXPORT_LIMITS.gifMaxPixels / (settings.width * settings.height)),
  );
  return {
    width: Math.max(EXPORT_LIMITS.minDimension, Math.floor(settings.width * scale)),
    height: Math.max(EXPORT_LIMITS.minDimension, Math.floor(settings.height * scale)),
  };
}

export function resolveExportPlan(
  source: ExportFrameSource,
  settings: ExportSettings,
): ResolvedExportPlan {
  validateSource(source);
  validateDimensions(settings);
  validateFpsAndTrim(source, settings);
  if (settings.format === "gif") {
    const { width, height } = gifDimensions(settings);
    const fps = Math.min(settings.fps, EXPORT_LIMITS.gifMaxFps);
    const frameCount = frameCountFor(settings, fps);
    if (frameCount > EXPORT_LIMITS.gifMaxFrames) {
      throw tooLarge(
        `GIF export of ${frameCount} frames exceeds the ${EXPORT_LIMITS.gifMaxFrames}-frame cap; shorten the trim or lower fps.`,
      );
    }
    return {
      width,
      height,
      fps,
      frameCount,
      transparentBackground: settings.transparentBackground,
    };
  }
  const frameCount = frameCountFor(settings, settings.fps);
  if (frameCount > EXPORT_LIMITS.maxFrames) {
    throw tooLarge(
      `Export of ${frameCount} frames exceeds the ${EXPORT_LIMITS.maxFrames}-frame cap; shorten the trim or lower fps.`,
    );
  }
  return {
    width: settings.width,
    height: settings.height,
    fps: settings.fps,
    frameCount,
    // MP4/WebM/PNG-video path: transparency only survives in GIF/PNG.
    transparentBackground: settings.format === "png" && settings.transparentBackground,
  };
}

/** PNG still plan: scale multiplies the requested pixels. */
export function resolvePngPlan(
  source: ExportFrameSource,
  settings: ExportSettings,
  atSeconds: number,
): ResolvedExportPlan {
  validateSource(source);
  validateDimensions(settings);
  if (
    !Number.isInteger(settings.fps) ||
    settings.fps < EXPORT_LIMITS.minFps ||
    settings.fps > EXPORT_LIMITS.maxFps
  ) {
    throw unsupported(
      `Export fps must be an integer in ${EXPORT_LIMITS.minFps}..${EXPORT_LIMITS.maxFps}, got ${settings.fps}.`,
    );
  }
  if (!EXPORT_LIMITS.pngScales.some((scale) => scale === settings.scale)) {
    throw unsupported(`PNG scale must be 1 or 2, got ${settings.scale}.`);
  }
  if (
    !Number.isFinite(atSeconds) ||
    atSeconds < 0 ||
    atSeconds > source.durationSeconds + EPSILON
  ) {
    throw unsupported(
      `PNG still time ${atSeconds}s is outside the scene duration ${source.durationSeconds}s.`,
    );
  }
  const width = settings.width * settings.scale;
  const height = settings.height * settings.scale;
  if (width * height > EXPORT_LIMITS.maxPixels) {
    throw tooLarge(
      `PNG still ${width}×${height} exceeds the ${EXPORT_LIMITS.maxPixels}px area cap.`,
    );
  }
  return {
    width,
    height,
    fps: settings.fps,
    frameCount: 1,
    transparentBackground: settings.transparentBackground,
  };
}
