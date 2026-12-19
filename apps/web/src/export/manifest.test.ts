import { describe, expect, it } from "vitest";
import { buildManifest, exportFilename } from "./manifest";
import { resolveExportPlan } from "./plan";
import type { ExportFrameSource, ExportSettings } from "./types";

const source: ExportFrameSource = {
  title: "Test Scene!",
  durationSeconds: 10,
  sceneHash: "abc123",
  seed: 42,
  frameAt: () => {
    throw new Error("manifest must not sample frames");
  },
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

describe("manifest", () => {
  it("is pure and carries no secret-shaped fields", () => {
    const plan = resolveExportPlan(source, settings);
    const a = buildManifest(source, settings, plan, "2026-12-19T00:00:00.000Z");
    const b = buildManifest(source, settings, plan, "2026-12-19T00:00:00.000Z");
    expect(a).toEqual(b);
    expect(Object.keys(a).sort()).toEqual(
      [
        "app",
        "exportedAtIso",
        "fonts",
        "format",
        "fps",
        "frameCount",
        "height",
        "manifestVersion",
        "rendererVersion",
        "sceneHash",
        "seed",
        "title",
        "trimEndSeconds",
        "trimStartSeconds",
        "width",
      ].sort(),
    );
    expect(JSON.stringify(a)).not.toMatch(/api[_-]?key|token|secret|password|authorization/i);
    expect(a).toMatchObject({ frameCount: 60, width: 1280, height: 720, seed: 42 });
  });

  it("slugifies filenames", () => {
    expect(exportFilename("Test Scene!", "mp4")).toBe("test-scene.mp4");
    expect(exportFilename("y = √(x³)", "png")).toBe("y-x3.png");
    expect(exportFilename("!!!", "gif")).toBe("manimize-scene.gif");
  });
});
