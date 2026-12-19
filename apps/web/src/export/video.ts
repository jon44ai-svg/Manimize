import { EXPORT_CONFIG, EXPORT_MIME_TYPES } from "./config";
import { ExportFrameRenderer, throwIfAborted, yieldToEventLoop } from "./render-frame";
import {
  ExportError,
  type ExportFrameSource,
  type ExportManifest,
  type ExportOptions,
  type ExportSettings,
} from "./types";
import { frameTimeAt, type ResolvedExportPlan } from "./validate";

type VideoFormat = "mp4" | "webm";

/**
 * MP4 (H.264) / WebM (VP9, VP8 fallback) via WebCodecs + Mediabunny.
 * Frames are stepped deterministically (t = trimStart + i/fps) and fed
 * to CanvasSource with explicit timestamps — never realtime capture.
 * No WebCodecs/codec → honest ExportError("unsupported"); GIF/PNG still
 * work. MediaRecorder is deliberately not a fallback (docs/EXPORT.md).
 */
export async function encodeVideo(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  manifest: ExportManifest,
  options: ExportOptions,
): Promise<Blob> {
  const format: VideoFormat = settings.format === "webm" ? "webm" : "mp4";
  if (typeof VideoEncoder === "undefined") {
    throw new ExportError(
      "unsupported",
      `${format.toUpperCase()} export needs WebCodecs (VideoEncoder), unavailable in this browser. GIF and PNG export still work.`,
    );
  }
  const mediabunny = await import("mediabunny");
  const codec = await pickCodec(mediabunny.canEncodeVideo, format, plan);
  const renderer = new ExportFrameRenderer(plan.width, plan.height, false);
  const target = new mediabunny.BufferTarget();
  const output = new mediabunny.Output({
    format: format === "mp4" ? new mediabunny.Mp4OutputFormat() : new mediabunny.WebMOutputFormat(),
    target,
  });
  const canvasSource = new mediabunny.CanvasSource(renderer.canvas, {
    codec,
    quality: new mediabunny.Quality(EXPORT_CONFIG.videoQuality),
    keyFrameInterval: EXPORT_CONFIG.videoKeyFrameIntervalSeconds,
    latencyMode: "quality",
  });
  output.addVideoTrack(canvasSource, { frameRate: plan.fps });
  // Embed the reproducibility manifest; sidecar JSON is always returned too.
  output.setMetadataTags({
    title: manifest.title,
    comment: JSON.stringify(manifest),
    creationTime: null,
  });
  try {
    await output.start();
    await encodeFrames(source, settings, plan, renderer, canvasSource, options);
    throwIfAborted(options.signal);
    options.onProgress({
      phase: "muxing",
      framesDone: plan.frameCount,
      framesTotal: plan.frameCount,
    });
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw wrapEncodeError(error, format);
  } finally {
    renderer.dispose();
  }
  if (target.buffer === null) {
    throw new ExportError("encode-failed", `${format.toUpperCase()} muxing produced no data.`);
  }
  return new Blob([target.buffer], { type: EXPORT_MIME_TYPES[format] });
}

type CanEncodeVideo = (
  codec: "avc" | "vp9" | "vp8",
  options: { width: number; height: number; frameRate: number },
) => Promise<boolean>;

async function pickCodec(
  canEncodeVideo: CanEncodeVideo,
  format: VideoFormat,
  plan: ResolvedExportPlan,
): Promise<"avc" | "vp9" | "vp8"> {
  const candidates = format === "mp4" ? (["avc"] as const) : (["vp9", "vp8"] as const);
  for (const codec of candidates) {
    const supported = await canEncodeVideo(codec, {
      width: plan.width,
      height: plan.height,
      frameRate: plan.fps,
    }).catch(() => false);
    if (supported) return codec;
  }
  throw new ExportError(
    "unsupported",
    `This browser cannot encode ${format === "mp4" ? "H.264" : "VP9/VP8"} at ${plan.width}×${plan.height}. GIF and PNG export still work.`,
  );
}

async function encodeFrames(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  renderer: ExportFrameRenderer,
  canvasSource: { add(timestamp: number, duration?: number): Promise<void> },
  options: ExportOptions,
): Promise<void> {
  for (let frame = 0; frame < plan.frameCount; frame += 1) {
    throwIfAborted(options.signal);
    const scene = source.frameAt(frameTimeAt(settings, plan.fps, frame));
    await renderer.renderFrame(scene);
    // Awaiting add() applies encoder backpressure before the next render
    // overwrites the canvas.
    await canvasSource.add(frame / plan.fps, 1 / plan.fps);
    options.onProgress({ phase: "encoding", framesDone: frame + 1, framesTotal: plan.frameCount });
    if ((frame + 1) % EXPORT_CONFIG.yieldEveryFrames === 0) await yieldToEventLoop();
  }
  throwIfAborted(options.signal);
}

function wrapEncodeError(error: unknown, format: VideoFormat): ExportError {
  if (error instanceof ExportError) return error;
  const detail = error instanceof Error ? error.message : String(error);
  return new ExportError("encode-failed", `${format.toUpperCase()} encoding failed: ${detail}`);
}
