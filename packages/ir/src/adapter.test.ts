import { describe, expect, it } from "vitest";
import { parseScene } from "./index.js";
import { sceneToFrame } from "./adapter.js";
import { isFrameScene } from "./frame.js";

const scene = parseScene({
  version: 1,
  id: "demo",
  title: "Demo",
  size: { width: 1920, height: 1080 },
  parameters: [
    { id: "radius", label: "Radius", kind: "number", min: 0.1, max: 3, step: 0.05, default: 1 },
  ],
  timeline: { duration: 4, tracks: [] },
  nodes: [
    { kind: "axes", id: "axes", xRange: [-4, 4], yRange: [-2.25, 2.25] },
    { kind: "circle", id: "circle", radius: { param: "radius" } },
    { kind: "plot", id: "wave", expression: "sin(x)", domain: [-3, 3] },
    { kind: "tex", id: "label", latex: "r = 1" },
  ],
});

describe("sceneToFrame (authoring IR -> frame IR)", () => {
  it("produces a valid frame scene, skipping unsampled plot expressions", () => {
    const frame = sceneToFrame(scene);
    expect(isFrameScene(frame)).toBe(true);
    expect(frame.bounds).toEqual({ xMin: -4, xMax: 4, yMin: -2.25, yMax: 2.25 });
    expect(frame.nodes.map((n) => n.kind)).toEqual(["axes", "circle", "tex"]);
    expect(frame.params?.[0]?.key).toBe("radius");
  });

  it("resolves parameter references from params, then declared defaults", () => {
    const circle = sceneToFrame(scene).nodes.find((n) => n.kind === "circle");
    expect(circle?.kind === "circle" && circle.radius).toBe(1);
    const bigger = sceneToFrame(scene, { radius: 2.5 }).nodes.find((n) => n.kind === "circle");
    expect(bigger?.kind === "circle" && bigger.radius).toBe(2.5);
  });
});
