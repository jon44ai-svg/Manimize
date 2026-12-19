import type { SceneIR } from "@manimize/ir/frame";
import { describe, expect, it } from "vitest";
import { resolveExportPlan, resolvePngPlan } from "./plan";
import { ExportError, type ExportFrameSource, type ExportSettings } from "./types";
import { frameCountFor, frameTimeAt } from "./validate";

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

function expectExportError(run: () => unknown, code: string): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ExportError);
    if (error instanceof ExportError) expect(error.code).toBe(code);
    return;
  }
  throw new Error(`expected ExportError(${code})`);
}

describe("frame schedule (determinism)", () => {
  it("steps t = trimStart + i/fps while t < trimEnd", () => {
    expect(frameCountFor(settings, 30)).toBe(60);
    expect(frameTimeAt(settings, 30, 0)).toBe(1);
    expect(frameTimeAt(settings, 30, 59)).toBeCloseTo(1 + 59 / 30, 12);
    expect(frameCountFor({ ...settings, trimStartSeconds: 0, trimEndSeconds: 0.5 }, 30)).toBe(15);
    expect(frameCountFor({ ...settings, trimStartSeconds: 0, trimEndSeconds: 0.01 }, 30)).toBe(1);
  });
});

describe("settings validation", () => {
  it("rejects odd MP4 dimensions, bad fps and out-of-range trim", () => {
    expectExportError(() => resolveExportPlan(source, { ...settings, width: 1279 }), "unsupported");
    expectExportError(() => resolveExportPlan(source, { ...settings, fps: 0 }), "unsupported");
    expectExportError(() => resolveExportPlan(source, { ...settings, fps: 61 }), "unsupported");
    expectExportError(
      () => resolveExportPlan(source, { ...settings, trimEndSeconds: 11 }),
      "unsupported",
    );
    expectExportError(
      () => resolveExportPlan(source, { ...settings, trimStartSeconds: 3, trimEndSeconds: 3 }),
      "unsupported",
    );
  });

  it("caps frames and duration as too-large", () => {
    expectExportError(
      () =>
        resolveExportPlan(
          { ...source, durationSeconds: 600 },
          { ...settings, fps: 60, trimStartSeconds: 0, trimEndSeconds: 61 },
        ),
      "too-large",
    );
    expectExportError(
      () => resolveExportPlan(source, { ...settings, width: 3840, height: 3840 }),
      "too-large",
    );
  });

  it("downscales GIF to caps and honors transparency only where supported", () => {
    const gif = resolveExportPlan(source, {
      ...settings,
      format: "gif",
      width: 1920,
      height: 1080,
      fps: 60,
      transparentBackground: true,
    });
    expect(gif).toMatchObject({ width: 960, height: 540, fps: 30, transparentBackground: true });
    const mp4 = resolveExportPlan(source, { ...settings, transparentBackground: true });
    expect(mp4.transparentBackground).toBe(false);
  });

  it("validates PNG scale and still time", () => {
    expect(resolvePngPlan(source, { ...settings, format: "png", scale: 2 }, 5)).toMatchObject({
      width: 2560,
      height: 1440,
      frameCount: 1,
    });
    expectExportError(
      () => resolvePngPlan(source, { ...settings, format: "png", scale: 3 }, 5),
      "unsupported",
    );
    expectExportError(
      () => resolvePngPlan(source, { ...settings, format: "png" }, 11),
      "unsupported",
    );
  });
});
