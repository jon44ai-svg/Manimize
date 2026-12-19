import type { SceneIR } from "@manimize/ir/frame";
import { describe, expect, it } from "vitest";
import { exportPngStill, exportScene, probeExportSupport } from "./index";
import type { ExportFrameSource, ExportSettings } from "./types";

const scene: SceneIR = {
  version: 1,
  id: "test",
  title: "Test Scene",
  bounds: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
  timeline: { duration: 10 },
  nodes: [],
};

const source: ExportFrameSource = {
  title: "Test Scene!",
  durationSeconds: 10,
  sceneHash: "abc123",
  seed: 42,
  frameAt: () => scene,
};

const settings: ExportSettings = {
  format: "mp4",
  width: 1280,
  height: 720,
  fps: 30,
  trimStartSeconds: 1,
  trimEndSeconds: 3,
  transparentBackground: false,
  scale: 1,
};

const options = () => ({ signal: new AbortController().signal, onProgress: () => undefined });

describe("environment limits (node test env: no canvas/WebCodecs)", () => {
  it("probe reports GIF/PNG only", async () => {
    await expect(probeExportSupport()).resolves.toEqual({
      webCodecs: false,
      mp4: false,
      webm: false,
      gif: true,
      png: true,
      mediaRecorderFallback: false,
    });
  });

  it("MP4 rejects unsupported without WebCodecs; PNG rejects without canvas", async () => {
    await expect(exportScene(source, settings, options())).rejects.toMatchObject({
      code: "unsupported",
    });
    // Pixel-level determinism needs a real canvas: covered by the e2e
    // golden test (Stream G), not this node-env suite.
    await expect(
      exportPngStill(source, { ...settings, format: "png" }, 1, options()),
    ).rejects.toMatchObject({ code: "unsupported" });
  });

  it("pre-aborted signal rejects cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      exportScene(
        source,
        { ...settings, format: "gif" },
        {
          signal: controller.signal,
          onProgress: () => undefined,
        },
      ),
    ).rejects.toMatchObject({ code: "cancelled" });
  });
});
