import { EXPORT_CONFIG } from "./config";
import type { ExportSupport } from "./types";

/**
 * Feature-detect export support for UI enable/disable + copy. Async
 * because codec support is an async query (VideoEncoder.isConfigSupported
 * via Mediabunny's canEncodeVideo) at a representative 720p30 size.
 * GIF/PNG need only canvas, so they are always available.
 */
export async function probeExportSupport(): Promise<ExportSupport> {
  const webCodecs = typeof VideoEncoder !== "undefined";
  const mediaRecorderFallback =
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function";
  if (!webCodecs) {
    return { webCodecs, mp4: false, webm: false, gif: true, png: true, mediaRecorderFallback };
  }
  const probe = {
    width: EXPORT_CONFIG.probeWidth,
    height: EXPORT_CONFIG.probeHeight,
    frameRate: EXPORT_CONFIG.probeFps,
  };
  try {
    const mediabunny = await import("mediabunny");
    const [mp4, vp9, vp8] = await Promise.all([
      mediabunny.canEncodeVideo("avc", probe).catch(() => false),
      mediabunny.canEncodeVideo("vp9", probe).catch(() => false),
      mediabunny.canEncodeVideo("vp8", probe).catch(() => false),
    ]);
    return { webCodecs, mp4, webm: vp9 || vp8, gif: true, png: true, mediaRecorderFallback };
  } catch {
    return { webCodecs, mp4: false, webm: false, gif: true, png: true, mediaRecorderFallback };
  }
}
