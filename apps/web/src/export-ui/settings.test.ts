import { hashScene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { starterScene } from "../chat/starterScene";
import { IDENTITY_VIEW } from "../chat/viewTransform";
import { buildExportFrameSource } from "./frameSource";
import {
  dimensionsFor,
  effectiveFps,
  settingsFromChoices,
  trimError,
  type ExportChoices,
} from "./settings";

const CHOICES: ExportChoices = {
  format: "mp4",
  preset: "720p",
  aspect: "16:9",
  fps: 30,
  trimStartSeconds: 0,
  trimEndSeconds: 6,
  transparentBackground: false,
  doubleScale: false,
};

describe("export settings derivation", () => {
  it("derives preset/aspect dimensions with even edges", () => {
    expect(dimensionsFor("720p", "16:9")).toEqual({ width: 1280, height: 720 });
    expect(dimensionsFor("720p", "1:1")).toEqual({ width: 720, height: 720 });
    expect(dimensionsFor("720p", "9:16")).toEqual({ width: 720, height: 1280 });
    expect(dimensionsFor("1080p", "16:9")).toEqual({ width: 1920, height: 1080 });
    expect(dimensionsFor("1080p", "9:16")).toEqual({ width: 1080, height: 1920 });
  });

  it("caps GIF fps and leaves other formats alone", () => {
    expect(effectiveFps("gif", 60)).toBe(30);
    expect(effectiveFps("mp4", 60)).toBe(60);
    expect(settingsFromChoices({ ...CHOICES, format: "gif", fps: 60 }).fps).toBe(30);
  });

  it("applies PNG transparency and 2x only to PNG", () => {
    const png = settingsFromChoices({
      ...CHOICES,
      format: "png",
      transparentBackground: true,
      doubleScale: true,
    });
    expect(png.transparentBackground).toBe(true);
    expect(png.scale).toBe(2);
    const mp4 = settingsFromChoices({ ...CHOICES, transparentBackground: true, doubleScale: true });
    expect(mp4.transparentBackground).toBe(false);
    expect(mp4.scale).toBe(1);
  });

  it("validates trim against duration", () => {
    expect(trimError(CHOICES, 6)).toBeNull();
    expect(trimError({ ...CHOICES, trimStartSeconds: -1 }, 6)).not.toBeNull();
    expect(trimError({ ...CHOICES, trimEndSeconds: 7 }, 6)).not.toBeNull();
    expect(trimError({ ...CHOICES, trimStartSeconds: 3, trimEndSeconds: 3 }, 6)).not.toBeNull();
    expect(trimError({ ...CHOICES, format: "png", trimEndSeconds: 99 }, 6)).toBeNull();
  });
});

describe("export frame source", () => {
  it("carries title, duration, seed, hash and bakes params + view", async () => {
    const scene = starterScene();
    const source = await buildExportFrameSource(
      scene,
      { radius: 3 },
      { ...IDENTITY_VIEW, scale: 2 },
    );
    expect(source.title).toBe(scene.title);
    expect(source.durationSeconds).toBe(scene.timeline.duration);
    expect(source.seed).toBe(scene.seed);
    expect(source.sceneHash).toBe(await hashScene(scene));
    const frame = source.frameAt(0);
    // Identity bounds xMax 8 zoomed 2x -> 4.
    expect(frame.bounds.xMax).toBeCloseTo(4);
    expect(frame.title).toBe(scene.title);
  });

  it("captures slider values by value", async () => {
    const scene = starterScene();
    const params: Record<string, number> = { radius: 1 };
    const source = await buildExportFrameSource(scene, params, IDENTITY_VIEW);
    params["radius"] = 4;
    const circle = source.frameAt(0).nodes.find((node) => node.kind === "circle");
    expect(circle?.kind).toBe("circle");
    if (circle?.kind === "circle") expect(circle.radius).toBe(1);
  });
});
