import { describe, expect, it } from "vitest";
import { isObject, type JsonObject } from "./json-value.js";
import { sceneJsonSchema } from "./schema-json.js";
import { autoFixScene } from "./scene-auto-fix.js";
import { validateEnvelope } from "./validate-output.js";
/* Wave-4 pre-repair. NEW-SCHEMA: ir here lacks 3D/palette/camera3d, so
 * tests assert the auto-fixed doc the coordinator ir integration validates. */
function sceneDoc(nodes: unknown[], extra: JsonObject = {}): JsonObject {
  const size = { width: 960, height: 540 };
  const timeline = { duration: 6, tracks: [] };
  return { version: 1, id: "s", title: "S", size, timeline, nodes, ...extra };
}
function fixedScene(input: JsonObject): { scene: JsonObject; kinds: string[] } {
  const result = autoFixScene(input);
  if (!isObject(result.scene)) throw new Error("fixture shape");
  return { scene: result.scene, kinds: result.autoFixes.map((fix) => fix.kind) };
}
function nodesOf(scene: JsonObject): JsonObject[] {
  const nodes = scene["nodes"];
  if (!Array.isArray(nodes)) throw new Error("fixture shape");
  return nodes.filter(isObject);
}
describe("3D kind aliases", () => {
  it("aliases surface/3d-axes/sphere/scatter to frozen kinds", () => {
    const { scene, kinds } = fixedScene(
      sceneDoc([
        { id: "ax", kind: "3d-axes" },
        { id: "surf", kind: "surface", expression: "x*y", colormap: "viridis" },
        { id: "ball", kind: "sphere", radius: 1 },
        { id: "pts", kind: "scatter", points: [[0, 0, 0]] },
        { id: "v", kind: "Arrow3D", to: [1, 2, 3] },
      ]),
    );
    const nodes = nodesOf(scene);
    const kindsOf = nodes.map((node) => node["kind"]);
    expect(kindsOf).toEqual(["axes3d", "surface3d", "solid3d", "points3d", "vector3d"]);
    expect(nodes[2]?.["shape"]).toBe("sphere");
    // Defaults filled for the canonical kinds.
    expect(nodes[0]?.["zRange"]).toEqual([-5, 5]);
    expect(nodes[1]?.["xDomain"]).toEqual([-5, 5]);
    expect(kinds).toContain("kind-aliased");
  });
  it("fills/aliases solid3d shape and leaves unknown kinds for repair", () => {
    const { scene } = fixedScene(
      sceneDoc([
        { id: "a", kind: "solid3d", shape: "cube" },
        { id: "b", kind: "solid3d" },
        { id: "c", kind: "torus-knot" },
      ]),
    );
    const nodes = nodesOf(scene);
    expect(nodes[0]?.["shape"]).toBe("box");
    expect(nodes[1]?.["shape"]).toBe("sphere");
    expect(nodes[2]?.["kind"]).toBe("torus-knot");
  });
});
describe("colour tokens", () => {
  it("aliases palette/colormap/colour names and drops unknown tokens", () => {
    const { scene, kinds } = fixedScene(
      sceneDoc(
        [
          { id: "surf", kind: "surface3d", expression: "x", colormap: "color-blind" },
          { id: "a", kind: "circle", radius: 1, color: "gold" },
          { id: "b", kind: "circle", radius: 1, color: "viridis" },
          { id: "c", kind: "circle", radius: 1, color: "#F0A" },
        ],
        { palette: "colourblind", background: "navy" },
      ),
    );
    expect(scene["palette"]).toBe("colorblind");
    expect(scene["background"]).toBe("#304ffe");
    const nodes = nodesOf(scene);
    expect(nodes[0]?.["colormap"]).toBe("colorblind");
    expect(nodes[1]?.["color"]).toBe("#ffd700");
    expect(nodes[2]?.["color"]).toBeUndefined();
    expect(nodes[3]?.["color"]).toBe("#ff00aa");
    expect(kinds).toContain("token-fixed");
  });
  it("drops an unknown palette instead of failing validation", () => {
    const { scene } = fixedScene(
      sceneDoc([{ id: "c", kind: "circle", radius: 1 }], { palette: "rainbow" }),
    );
    expect(scene["palette"]).toBeUndefined();
  });
});
describe("camera3d", () => {
  it("fills partial camera, clamps elevation, drops non-object", () => {
    const partial = fixedScene(
      sceneDoc([{ id: "ax", kind: "axes3d" }], { camera3d: { elevationDeg: 140 } }),
    );
    expect(partial.scene["camera3d"]).toEqual({
      azimuthDeg: -35,
      elevationDeg: 90,
      distance: 12,
    });
    const dropped = fixedScene(sceneDoc([{ id: "ax", kind: "axes3d" }], { camera3d: "orbit" }));
    expect(dropped.scene["camera3d"]).toBeUndefined();
  });
});
describe("valid-per-new-schema 3D scene", () => {
  const envelope = {
    kind: "scene",
    scene: sceneDoc(
      [
        { id: "ax", kind: "axes3d", xRange: [-3, 3], yRange: [-3, 3], zRange: [-1, 2] },
        {
          id: "surf",
          kind: "surface3d",
          expression: "sin(x)*cos(y)",
          xDomain: [-3, 3],
          yDomain: [-3, 3],
          colormap: "viridis",
        },
      ],
      {
        palette: "viridis",
        background: "#0b1020",
        camera3d: { azimuthDeg: -35, elevationDeg: 25, distance: 12 },
      },
    ),
  };
  it("passes auto-fix unchanged (canonical tokens need no repair)", () => {
    const result = autoFixScene(envelope.scene);
    expect(result.autoFixes).toEqual([]);
    expect(result.scene).toEqual({ ...envelope.scene, parameters: [] });
  });
  it("NEW-SCHEMA: current ir validation rejects it until coordinator integrates ir", () => {
    const result = validateEnvelope(envelope, {
      currentScene: null,
      expressionChecker: null,
      repairBaseScene: null,
    });
    expect(result.ok).toBe(false);
  });
  it("JSON schema advertises 3D kinds, palette and camera3d", () => {
    const text = JSON.stringify(sceneJsonSchema);
    for (const needle of ["surface3d", "axes3d", "solid3d", "palette", "camera3d", "colormap"]) {
      expect(text).toContain(needle);
    }
  });
});
