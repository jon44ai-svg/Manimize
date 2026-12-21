import { describe, expect, it } from "vitest";
import type { Surface3dNode } from "@manimize/ir/frame";
import {
  buildNodeObject,
  pointsGeometry,
  surfaceGeometry,
  tubeGeometry,
  valueToUnit,
} from "./three.js";

describe("geometry builders (headless; no GL context in vitest)", () => {
  const surface: Surface3dNode = {
    id: "surf",
    kind: "surface3d",
    columns: 3,
    rows: 3,
    points: [
      [-1, -1, 0],
      [0, -1, 0],
      [1, -1, 0],
      [-1, 0, 0],
      null,
      [1, 0, 0],
      [-1, 1, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    values: [0, 0, 0, 0, null, 0, 0, 0, 1],
    valueRange: [0, 1],
    colormap: "viridis",
  };

  it("surface skips hole triangles, colors by value, normals point up", () => {
    const geometry = surfaceGeometry(surface, "default");
    expect(geometry.getAttribute("position").count).toBe(8);
    // 4 quads, every quad touches the center hole -> no triangles.
    expect(geometry.getIndex()?.count).toBe(0);
    const flat: Surface3dNode = {
      ...surface,
      points: surface.points.map((p) => p ?? [0, 0, 0]),
      values: surface.values.map((v) => v ?? 0),
    };
    const flatGeometry = surfaceGeometry(flat, "default");
    expect(flatGeometry.getIndex()?.count).toBe(24);
    const normals = flatGeometry.getAttribute("normal");
    for (let i = 0; i < normals.count; i += 1) expect(normals.getY(i)).toBeCloseTo(1);
    const colors = flatGeometry.getAttribute("color");
    // Last vertex value=1 -> viridis top (#fde725) in linear space: r high.
    expect(colors.getX(8)).toBeGreaterThan(0.8);
    expect(colors.getX(0)).toBeLessThan(0.1);
    expect(valueToUnit(5, [0, 10])).toBe(0.5);
    expect(valueToUnit(5, [5, 5])).toBe(0.5);
  });

  it("tube and points geometry counts are exact", () => {
    const tube = tubeGeometry(
      [
        [0, 0, 0],
        [1, 0, 1],
        [2, 0, 2],
      ],
      0.1,
      6,
    );
    expect(tube.getAttribute("position").count).toBe(18);
    expect(tube.getIndex()?.count).toBe(2 * 6 * 6);
    const points = pointsGeometry(
      {
        id: "p",
        kind: "points3d",
        items: [
          { at: [0, 0, 0], value: 0 },
          { at: [1, 1, 1], value: 10 },
        ],
        colormap: "mono",
        valueRange: [0, 10],
      },
      "default",
    );
    expect(points.getAttribute("position").count).toBe(2);
    expect(points.getAttribute("color").getX(1)).toBeGreaterThan(
      points.getAttribute("color").getX(0),
    );
  });

  it("buildNodeObject covers 3D kinds and ignores 2D kinds", () => {
    const kinds = [
      { id: "a", kind: "axes3d", xRange: [-1, 1], yRange: [-1, 1], zRange: [-1, 1] },
      surface,
      { id: "p", kind: "points3d", items: [{ at: [0, 0, 0] }] },
      {
        id: "l",
        kind: "line3d",
        points: [
          [0, 0, 0],
          [1, 1, 1],
        ],
      },
      { id: "v", kind: "vector3d", from: [0, 0, 0], to: [1, 0, 0] },
      {
        id: "c",
        kind: "curve3d",
        points: [
          [0, 0, 0],
          [1, 1, 1],
        ],
      },
      { id: "s", kind: "solid3d", shape: "cone", center: [0, 0, 0] },
      { id: "g", kind: "grid3d" },
      { id: "cube", kind: "cube3d", matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
    ] as const;
    for (const node of kinds) expect(buildNodeObject(node, "colorblind"), node.kind).not.toBeNull();
    expect(
      buildNodeObject({ id: "t", kind: "text", at: [0, 0], text: "hi" }, "default"),
    ).toBeNull();
  });
});
