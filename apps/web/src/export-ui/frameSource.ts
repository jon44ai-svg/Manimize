import { effectiveDurationSeconds, hashScene, sceneToFrame, type Scene } from "@manimize/ir";
import { applyViewToFrame, type ViewTransform } from "../chat/viewTransform";
import { DEFAULT_EXPORT_SEED } from "./config";
import type { ExportFrameSource } from "./types";

/**
 * Build the encoder's frame source from the live stage state: the scene,
 * the current slider values, and the current pan/zoom view. The view is
 * baked in — frameAt applies the same applyViewToFrame transform the
 * stage renderer uses, so the export shows what the user framed.
 * Slider values are captured by value at export time; later slider
 * moves do not leak into a running export.
 */
export async function buildExportFrameSource(
  scene: Scene,
  params: Readonly<Record<string, number>>,
  view: ViewTransform,
): Promise<ExportFrameSource> {
  const capturedParams = { ...params };
  const capturedView = { ...view };
  return {
    title: scene.title,
    // Playback seconds (scene duration / tempo): the exported video runs
    // as long as the stage plays. frameAt takes playback time too —
    // sceneToFrame applies tempo — so trim/frame plan need no tempo math.
    durationSeconds: effectiveDurationSeconds(scene),
    sceneHash: await hashScene(scene),
    seed: scene.seed ?? DEFAULT_EXPORT_SEED,
    frameAt: (timeSeconds) =>
      applyViewToFrame(sceneToFrame(scene, capturedParams, timeSeconds), capturedView),
  };
}
