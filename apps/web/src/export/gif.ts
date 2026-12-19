import { EXPORT_CONFIG, EXPORT_MIME_TYPES } from "./config";
import { GifFrameEncoder } from "./gif-encode";
import type { GifWorkerRequest } from "./gif-protocol";
import { GifWorkerSession } from "./gif-session";
import { ExportFrameRenderer, throwIfAborted, yieldToEventLoop } from "./render-frame";
import {
  ExportError,
  type ExportFrameSource,
  type ExportOptions,
  type ExportSettings,
} from "./types";
import { frameTimeAt, type ResolvedExportPlan } from "./validate";

/**
 * GIF export: main thread renders frames deterministically and streams
 * RGBA buffers (transferred) to gif-worker.ts for quantize/LZW. A small
 * pipeline depth overlaps rendering with encoding while bounding memory.
 * Cancel terminates the worker. Without Worker support the same encoder
 * runs on the main thread with periodic yields.
 */
export async function encodeGif(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  options: ExportOptions,
): Promise<Blob> {
  const renderer = new ExportFrameRenderer(plan.width, plan.height, plan.transparentBackground);
  try {
    const bytes =
      typeof Worker === "undefined"
        ? await encodeOnMainThread(source, settings, plan, renderer, options)
        : await encodeInWorker(source, settings, plan, renderer, options);
    // Copy into an ArrayBuffer-backed view for BlobPart.
    return new Blob([new Uint8Array(bytes)], { type: EXPORT_MIME_TYPES.gif });
  } finally {
    renderer.dispose();
  }
}

async function renderFramePixels(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  renderer: ExportFrameRenderer,
  frame: number,
): Promise<Uint8ClampedArray> {
  await renderer.renderFrame(source.frameAt(frameTimeAt(settings, plan.fps, frame)));
  return renderer.readPixels();
}

async function encodeOnMainThread(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  renderer: ExportFrameRenderer,
  options: ExportOptions,
): Promise<Uint8Array> {
  const encoder = new GifFrameEncoder(
    plan.width,
    plan.height,
    plan.transparentBackground,
    plan.fps,
  );
  for (let frame = 0; frame < plan.frameCount; frame += 1) {
    throwIfAborted(options.signal);
    encoder.addFrame(await renderFramePixels(source, settings, plan, renderer, frame));
    options.onProgress({ phase: "encoding", framesDone: frame + 1, framesTotal: plan.frameCount });
    await yieldToEventLoop();
  }
  return encoder.finish();
}

async function encodeInWorker(
  source: ExportFrameSource,
  settings: ExportSettings,
  plan: ResolvedExportPlan,
  renderer: ExportFrameRenderer,
  options: ExportOptions,
): Promise<Uint8Array> {
  throwIfAborted(options.signal);
  const session = new GifWorkerSession(plan, options);
  try {
    for (let frame = 0; frame < plan.frameCount; frame += 1) {
      throwIfAborted(options.signal);
      const pixels = await renderFramePixels(source, settings, plan, renderer, frame);
      throwIfAborted(options.signal);
      const buffer = pixels.buffer;
      if (!(buffer instanceof ArrayBuffer)) {
        throw new ExportError("encode-failed", "GIF frame buffer is not transferable.");
      }
      const request: GifWorkerRequest = { type: "frame", buffer };
      session.worker.postMessage(request, [buffer]);
      const inFlight = frame + 1 - session.framesAcked();
      if (inFlight >= EXPORT_CONFIG.gifPipelineDepth) {
        await session.waitForAck(frame + 1 - EXPORT_CONFIG.gifPipelineDepth + 1);
        throwIfAborted(options.signal);
      }
      if ((frame + 1) % EXPORT_CONFIG.yieldEveryFrames === 0) await yieldToEventLoop();
    }
    options.onProgress({
      phase: "muxing",
      framesDone: plan.frameCount,
      framesTotal: plan.frameCount,
    });
    const finish: GifWorkerRequest = { type: "finish" };
    session.worker.postMessage(finish);
    return await session.done;
  } catch (error) {
    session.worker.terminate();
    // Prevent an unhandled rejection from the abandoned done promise.
    session.done.catch(() => undefined);
    throw error;
  }
}
