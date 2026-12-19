/**
 * Export tunables. Every cap/threshold the encoder enforces lives here so
 * docs/EXPORT.md and the UI can quote the same numbers the code uses.
 */
export const EXPORT_LIMITS = {
  /** Smallest accepted frame edge, px. */
  minDimension: 2,
  /** Largest accepted frame edge, px (4K UHD width). */
  maxDimension: 3840,
  /** Largest accepted frame area, px (3840×2160). */
  maxPixels: 3840 * 2160,
  minFps: 1,
  maxFps: 60,
  /** Longest exportable trim, seconds. */
  maxDurationSeconds: 120,
  /** Most frames in one video export (60 s at 60 fps / 120 s at 30 fps). */
  maxFrames: 3600,
  /** GIF is palette/LZW-bound: settings above these caps are downscaled. */
  gifMaxWidth: 960,
  gifMaxHeight: 960,
  gifMaxPixels: 960 * 540,
  gifMaxFps: 30,
  gifMaxFrames: 900,
  /** PNG still scale factors the UI may request. */
  pngScales: [1, 2],
} as const;

export const EXPORT_CONFIG = {
  /** Bumped when frame rendering changes in a way that alters pixels. */
  rendererVersion: "canvas2d-1+three-1",
  /** Fonts baked into frames by Canvas2dRenderer (tex serif fallback). */
  fonts: ["system-ui, sans-serif", "Georgia, 'Times New Roman', serif"],
  /** World-bounds padding as a fraction of the shorter frame edge.
   *  Matches the stage: 40 px at 960×540. */
  paddingFractionOfShortEdge: 40 / 540,
  /** Mediabunny qualitative quality for MP4/WebM. */
  videoQuality: "high",
  videoKeyFrameIntervalSeconds: 2,
  /** Yield to the event loop every N frames so the UI stays responsive. */
  yieldEveryFrames: 8,
  /** GIF frames allowed in flight to the worker before backpressure. */
  gifPipelineDepth: 4,
  gifPaletteColors: 256,
  /** Alpha below this (0-255) becomes fully transparent in GIF (1-bit). */
  gifAlphaThreshold: 128,
  /** Dimensions/codec probe size for probeExportSupport(). */
  probeWidth: 1280,
  probeHeight: 720,
  probeFps: 30,
} as const;

export const EXPORT_MIME_TYPES = {
  mp4: "video/mp4",
  webm: "video/webm",
  gif: "image/gif",
  png: "image/png",
} as const;
