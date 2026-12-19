import type { ExportFormat } from "./types";

/** Export UI tunables (presets/aspects/fps), not encoder limits. */

export type ExportPreset = "720p" | "1080p";
export type ExportAspect = "16:9" | "1:1" | "9:16";

export const EXPORT_PRESETS: readonly { readonly id: ExportPreset; readonly label: string }[] = [
  { id: "720p", label: "720p" },
  { id: "1080p", label: "1080p" },
];

export const EXPORT_ASPECTS: readonly { readonly id: ExportAspect; readonly label: string }[] = [
  { id: "16:9", label: "16:9 landscape" },
  { id: "1:1", label: "1:1 square" },
  { id: "9:16", label: "9:16 portrait" },
];

/** Short edge in pixels per preset; the long edge follows the aspect. */
export const PRESET_SHORT_EDGE_PIXELS: Readonly<Record<ExportPreset, number>> = {
  "720p": 720,
  "1080p": 1080,
};

export const EXPORT_FPS_OPTIONS: readonly number[] = [30, 60];

/** GIF frame delays quantize coarsely; the UI caps GIF at this fps. */
export const GIF_MAX_FPS = 30;

/** Encoder GIF pixel cap (export/config.ts EXPORT_LIMITS): larger
 * presets are downscaled to fit, manifest records effective dims. */
export const GIF_MAX_PIXELS = 960 * 540;

export const FORMAT_LABELS: Readonly<Record<ExportFormat, string>> = {
  mp4: "MP4 video",
  webm: "WebM video",
  gif: "GIF animation",
  png: "PNG still",
};

/** Formats always offered; WebM appears only when the probe supports it. */
export const BASE_FORMATS: readonly ExportFormat[] = ["mp4", "gif", "png"];

export const DEFAULT_FORMAT: ExportFormat = "mp4";
export const DEFAULT_PRESET: ExportPreset = "720p";
export const DEFAULT_ASPECT: ExportAspect = "16:9";
export const DEFAULT_FPS = 30;

/** Seed fallback when a scene somehow lacks one (schema defaults it to 0). */
export const DEFAULT_EXPORT_SEED = 0;

/** Trim inputs step in tenths of a second. */
export const TRIM_STEP_SECONDS = 0.1;
