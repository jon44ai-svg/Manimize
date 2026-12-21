import { describe, expect, it } from "vitest";
import { hashScene, parseScene, validateScene, type SceneInput } from "./index.js";
import { legacyScene, scene3d } from "./three-d-fixture.js";

describe("hash stability", () => {
  it("pre-wave-4 scene hashes exactly as on base f4ee5dc", async () => {
    expect(await hashScene(parseScene(legacyScene))).toBe(
      "f99314688aef11af407fd7ba2289ffaaea592e35f888ce1b93a53262344af67e",
    );
    const parsed = parseScene(legacyScene);
    expect("palette" in parsed).toBe(false);
    expect("camera3d" in parsed).toBe(false);
    expect(parsed.nodes.every((n) => !("color" in n))).toBe(true);
  });
});

describe("3D authoring schema + semantic checks", () => {
  it("accepts a full 3D scene; absent optionals stay absent", () => {
    const scene = parseScene(scene3d);
    expect(scene.palette).toBe("viridis");
    expect(scene.camera3d?.distance).toBe(11);
    const surf = scene.nodes.find((n) => n.kind === "surface3d");
    expect(surf?.kind === "surface3d" && surf.wireframe).toBeUndefined();
  });

  it("rejects bad ranges, scopes, caps and length mismatches", () => {
    const codes = (nodes: SceneInput["nodes"]): string[] => {
      const result = validateScene({ ...scene3d, nodes });
      return result.ok ? [] : result.error.issues.map((i) => i.code);
    };
    expect(
      codes([{ kind: "axes3d", id: "a", xRange: [3, -3], yRange: [0, 1], zRange: [0, 1] }]),
    ).toContain("bad_range");
    expect(
      codes([{ kind: "surface3d", id: "s", expression: "sin(z)", xRange: [0, 1], yRange: [0, 1] }]),
    ).toContain("bad_expression");
    expect(
      codes([
        {
          kind: "surface3d",
          id: "s",
          expression: "x",
          xRange: [0, 1],
          yRange: [0, 1],
          resolution: [128, 128],
        },
      ]),
    ).not.toContain("cap_exceeded"); // 16384 <= 16641 budget
    expect(codes([{ kind: "points3d", id: "p", points: [[0, 0, 0]], values: [1, 2] }])).toContain(
      "length_mismatch",
    );
    expect(
      codes([
        {
          kind: "curve3d",
          id: "c",
          xExpression: "x",
          yExpression: "0",
          zExpression: "0",
          parameterRange: [0, 1],
        },
      ]),
    ).toContain("bad_expression");
    expect(codes([{ kind: "solid3d", id: "b", shape: "box", dimensions: [1, 0, 1] }])).toContain(
      "bad_range",
    );
  });

  it("rejects unknown palette/color/camera values at schema level", () => {
    expect(validateScene({ ...scene3d, palette: "rainbow" }).ok).toBe(false);
    expect(
      validateScene({
        ...scene3d,
        nodes: [
          {
            kind: "line3d",
            id: "l",
            points: [
              [0, 0, 0],
              [1, 1, 1],
            ],
            color: "red",
          },
        ],
      }).ok,
    ).toBe(false);
    expect(
      validateScene({ ...scene3d, camera3d: { azimuthDeg: 0, elevationDeg: 120, distance: 5 } }).ok,
    ).toBe(false);
  });
});
