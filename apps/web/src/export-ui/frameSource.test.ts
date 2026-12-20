import { parseScene, withTempo, type Scene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { IDENTITY_VIEW } from "../chat/viewTransform";
import { resolveExportPlan } from "../export/plan";
import type { ExportSettings } from "../export/types";
import { buildExportFrameSource } from "./frameSource";

function animatedScene(): Scene {
  return parseScene({
    version: 1,
    id: "export-tempo",
    title: "Export tempo",
    size: { width: 960, height: 540 },
    timeline: {
      duration: 6,
      tracks: [
        {
          id: "fade",
          targetId: "bob",
          property: "opacity",
          keyframes: [
            { time: 0, value: 0 },
            { time: 6, value: 1, easing: "linear" },
          ],
        },
      ],
    },
    nodes: [{ kind: "circle", id: "bob", radius: 1 }],
  });
}

const SETTINGS: ExportSettings = {
  format: "mp4",
  width: 960,
  height: 540,
  fps: 30,
  trimStartSeconds: 0,
  trimEndSeconds: 3,
  transparentBackground: false,
  scale: 1,
};

describe("export frame source at tempo", () => {
  it("reports playback duration and samples scene time = playback * tempo", async () => {
    const source = await buildExportFrameSource(withTempo(animatedScene(), 2), {}, IDENTITY_VIEW);
    expect(source.durationSeconds).toBe(3);
    const halfway = source.frameAt(1.5).nodes.find((node) => node.id === "bob");
    expect(halfway?.style?.opacity).toBeCloseTo(0.5);
    const end = source.frameAt(3).nodes.find((node) => node.id === "bob");
    expect(end?.style?.opacity).toBe(1);
  });

  it("export plan frame count follows the tempo-shortened duration", async () => {
    const fast = await buildExportFrameSource(withTempo(animatedScene(), 2), {}, IDENTITY_VIEW);
    expect(resolveExportPlan(fast, SETTINGS).frameCount).toBe(90);
    const slow = await buildExportFrameSource(withTempo(animatedScene(), 0.5), {}, IDENTITY_VIEW);
    expect(slow.durationSeconds).toBe(12);
    expect(resolveExportPlan(slow, { ...SETTINGS, trimEndSeconds: 12 }).frameCount).toBe(360);
  });

  it("tempo absent keeps the original duration", async () => {
    const source = await buildExportFrameSource(animatedScene(), {}, IDENTITY_VIEW);
    expect(source.durationSeconds).toBe(6);
  });
});
