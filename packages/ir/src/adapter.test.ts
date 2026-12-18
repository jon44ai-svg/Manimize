import { describe, expect, it } from "vitest";
import { parseScene } from "./index.js";
import { sceneToFrame } from "./adapter.js";
import { isFrameScene, type SceneNode as FrameNode } from "./frame.js";
import { sceneSchema, type Scene } from "./schema.js";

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

function frameNode(frame: ReturnType<typeof sceneToFrame>, id: string): FrameNode {
  const node = frame.nodes.find((n) => n.id === id);
  if (node === undefined) throw new Error(`no frame node "${id}"`);
  return node;
}

function makeScene(overrides: Record<string, unknown>): Scene {
  return parseScene({
    version: 1,
    id: "s",
    title: "S",
    size: { width: 800, height: 600 },
    parameters: [],
    timeline: { duration: 4, tracks: [] },
    nodes: [],
    ...overrides,
  });
}

describe("sceneToFrame (authoring IR -> frame IR)", () => {
  it("produces a valid frame scene with the plot sampled", () => {
    const frame = sceneToFrame(scene);
    expect(isFrameScene(frame)).toBe(true);
    expect(frame.bounds).toEqual({ xMin: -4, xMax: 4, yMin: -2.25, yMax: 2.25 });
    expect(frame.nodes.map((n) => n.kind)).toEqual(["axes", "circle", "plot", "tex"]);
    expect(frame.params?.[0]?.key).toBe("radius");
    const wave = frameNode(frame, "wave");
    if (wave.kind !== "plot") throw new Error("wave is not a plot");
    expect(wave.points).toHaveLength(256);
    expect(wave.points[0]?.[0]).toBe(-3);
    expect(wave.points[0]?.[1]).toBeCloseTo(Math.sin(-3));
    expect(Math.max(...wave.points.map((p) => p[1]))).toBeGreaterThan(0.99);
  });

  it("resolves parameter references from params, then declared defaults", () => {
    const circle = frameNode(sceneToFrame(scene), "circle");
    expect(circle.kind === "circle" && circle.radius).toBe(1);
    const bigger = frameNode(sceneToFrame(scene, { radius: 2.5 }), "circle");
    expect(bigger.kind === "circle" && bigger.radius).toBe(2.5);
  });

  it("samples plot expressions against slider values, capping sample count", () => {
    const ampScene = makeScene({
      parameters: [{ id: "amp", label: "Amp", kind: "number", min: 0, max: 5, default: 2 }],
      nodes: [
        {
          kind: "plot",
          id: "wave",
          expression: "amp * sin(x)",
          domain: [0, 3.14159],
          samples: 100000,
        },
      ],
    });
    const wave = frameNode(sceneToFrame(ampScene, { amp: 3 }), "wave");
    if (wave.kind !== "plot") throw new Error("wave is not a plot");
    expect(wave.points).toHaveLength(4096);
    expect(Math.max(...wave.points.map((p) => p[1]))).toBeCloseTo(3, 2);
    const defaulted = frameNode(sceneToFrame(ampScene), "wave");
    if (defaulted.kind !== "plot") throw new Error("wave is not a plot");
    expect(Math.max(...defaulted.points.map((p) => p[1]))).toBeCloseTo(2, 2);
  });

  it("drops non-finite plot samples and skips unrenderable plots", () => {
    const pole = makeScene({
      nodes: [{ kind: "plot", id: "inv", expression: "1 / x", domain: [-1, 1], samples: 5 }],
    });
    const inv = frameNode(sceneToFrame(pole), "inv");
    if (inv.kind !== "plot") throw new Error("inv is not a plot");
    expect(inv.points.map((p) => p[0])).toEqual([-1, -0.5, 0.5, 1]);
    // Bypass semantic validation (adapter must still not crash or eval).
    const broken = sceneSchema.parse({
      version: 1,
      id: "b",
      title: "B",
      size: { width: 10, height: 10 },
      timeline: { duration: 1 },
      nodes: [{ kind: "plot", id: "bad", expression: "x; process.exit()", domain: [0, 1] }],
    });
    expect(sceneToFrame(broken).nodes).toEqual([]);
  });
});
