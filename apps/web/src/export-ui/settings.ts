import {
  DEFAULT_ASPECT,
  DEFAULT_FORMAT,
  DEFAULT_FPS,
  DEFAULT_PRESET,
  GIF_MAX_FPS,
  PRESET_SHORT_EDGE_PIXELS,
  type ExportAspect,
  type ExportPreset,
} from "./config";
import type { ExportFormat, ExportSettings } from "./types";

/** Pure derivation of encoder settings from panel choices. */

export interface ExportChoices {
  readonly format: ExportFormat;
  readonly preset: ExportPreset;
  readonly aspect: ExportAspect;
  readonly fps: number;
  readonly trimStartSeconds: number;
  readonly trimEndSeconds: number;
  readonly transparentBackground: boolean;
  readonly doubleScale: boolean;
}

export interface ExportDimensions {
  readonly width: number;
  readonly height: number;
}

/**
 * Preset names the short edge (720p portrait is 720x1280). Dimensions
 * are even, as H.264 encoders require.
 */
export function dimensionsFor(preset: ExportPreset, aspect: ExportAspect): ExportDimensions {
  const shortEdge = PRESET_SHORT_EDGE_PIXELS[preset];
  const longEdge = Math.round((shortEdge * 16) / 9 / 2) * 2;
  switch (aspect) {
    case "16:9":
      return { width: longEdge, height: shortEdge };
    case "1:1":
      return { width: shortEdge, height: shortEdge };
    case "9:16":
      return { width: shortEdge, height: longEdge };
  }
}

/** GIF fps is capped; other formats keep the chosen fps. */
export function effectiveFps(format: ExportFormat, chosenFps: number): number {
  return format === "gif" ? Math.min(chosenFps, GIF_MAX_FPS) : chosenFps;
}

export function trimError(choices: ExportChoices, durationSeconds: number): string | null {
  if (choices.format === "png") return null;
  const { trimStartSeconds: start, trimEndSeconds: end } = choices;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "Trim values must be numbers.";
  if (start < 0) return "Trim start cannot be before 0s.";
  if (end > durationSeconds)
    return `Trim end cannot exceed the scene duration (${durationSeconds}s).`;
  if (end <= start) return "Trim end must be after trim start.";
  return null;
}

export function settingsFromChoices(choices: ExportChoices): ExportSettings {
  const { width, height } = dimensionsFor(choices.preset, choices.aspect);
  return {
    format: choices.format,
    width,
    height,
    fps: effectiveFps(choices.format, choices.fps),
    trimStartSeconds: choices.trimStartSeconds,
    trimEndSeconds: choices.trimEndSeconds,
    transparentBackground: choices.format === "png" && choices.transparentBackground,
    scale: choices.format === "png" && choices.doubleScale ? 2 : 1,
  };
}

/** Panel defaults: full-duration trim, no transparency/2x. */
export function defaultExportChoices(durationSeconds: number): ExportChoices {
  return {
    format: DEFAULT_FORMAT,
    preset: DEFAULT_PRESET,
    aspect: DEFAULT_ASPECT,
    fps: DEFAULT_FPS,
    trimStartSeconds: 0,
    trimEndSeconds: durationSeconds,
    transparentBackground: false,
    doubleScale: false,
  };
}
