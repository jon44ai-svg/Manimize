import { describe, expect, it } from "vitest";
import { NODE_KINDS_3D as IR_KINDS_3D, type SceneIR, type Surface3dNode } from "@manimize/ir/frame";
import { NODE_KINDS_3D, sceneNeeds3d } from "./port.js";
import {
  ThreeRenderer,
  buildNodeObject,
  camera3dFromOrbit,
  defaultOrbit,
  mathToThree,
  orbitBy,
  orbitCameraPosition,
  orbitFromCamera3d,
  panOrbit,
  pointsGeometry,
  surfaceGeometry,
  threeToMath,
  tubeGeometry,
  valueToUnit,
  zoomOrbit,
} from "./three.js";

const baseScene: SceneIR = {
  version: 1,
  id: "s",
  title: "S",
  background: "#0f1115",
  bounds: { xMin: -3, xMax: 3, yMin: -3, yMax: 3 },
  timeline: { duration: 6, loop: true },
  nodes: [],
};

describe("orbit / camera3d conversion", () => {
  it("math z-up maps to Three y-up and back", () => {
    expect(mathToThree([1, 2, 3])).toEqual([1, 3, -2]);
    expect(threeToMath(mathToThree([1, 2, 3]))).toEqual([1, 2, 3]);
  });

  it("camera3d -> orbit -> camera3d round-trips", () => {
    const camera = {
      azimuthDeg: -50,
      elevationDeg: 32,
      distance: 11,
      target: [1, 2, 0.5] as const,
    };
    const orbit = orbitFromCamera3d(camera);
    expect(
      Math.hypot(...orbitCameraPosition(orbit).map((v, i) => v - (orbit.target[i] ?? 0))),
    ).toBeCloseTo(11);
    const back = camera3dFromOrbit(orbit);
    expect(back.azimuthDeg).toBeCloseTo(-50, 6);
    expect(back.elevationDeg).toBeCloseTo(32, 6);
    expect(back.distance).toBeCloseTo(11, 6);
    expect(back.target?.[0]).toBeCloseTo(1, 6);
    expect(back.target?.[1]).toBeCloseTo(2, 6);
    expect(back.target?.[2]).toBeCloseTo(0.5, 6);
  });

  it("orbitBy/zoomOrbit/panOrbit move and clamp", () => {
    const orbit = defaultOrbit();
    orbitBy(orbit, 100, 10_000);
    expect(orbit.theta).toBeCloseTo(0.7 - 0.8);
    expect(orbit.phi).toBeGreaterThan(0);
    expect(orbit.phi).toBeLessThan(Math.PI);
    zoomOrbit(orbit, 0.001);
    expect(orbit.radius).toBe(2);
    zoomOrbit(orbit, 1000);
    expect(orbit.radius).toBe(60);
    const before = [...orbit.target];
    panOrbit(orbit, 50, -20, 500);
    expect(orbit.target).not.toEqual(before);
    // Pan stays in the camera plane: distance to camera is preserved-ish
    // (target moved perpendicular to view direction).
    const cameraPos = orbitCameraPosition({
      ...orbit,
      target: [before[0] ?? 0, before[1] ?? 0, before[2] ?? 0],
    });
    const view = [before[0] ?? 0, before[1] ?? 0, before[2] ?? 0].map(
      (v, i) => v - (cameraPos[i] ?? 0),
    );
    const moved = orbit.target.map((v, i) => v - (before[i] ?? 0));
    const dot = moved.reduce((sum, v, i) => sum + v * (view[i] ?? 0), 0);
    expect(Math.abs(dot)).toBeLessThan(1e-6);
  });
});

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

describe("sceneNeeds3d + deterministic camera", () => {
  it("port kind list agrees with IR NODE_KINDS_3D", () => {
    expect([...NODE_KINDS_3D].sort()).toEqual([...IR_KINDS_3D].sort());
    expect(sceneNeeds3d(baseScene)).toBe(false);
    expect(
      sceneNeeds3d({
        ...baseScene,
        nodes: [{ id: "s", kind: "solid3d", shape: "box", center: [0, 0, 0] }],
      }),
    ).toBe(true);
  });

  it("baked camera applies on change only; orbit survives same-camera frames", () => {
    const renderer = new ThreeRenderer();
    const camera = { azimuthDeg: -50, elevationDeg: 32, distance: 11 };
    renderer.setScene({ ...baseScene, camera3d: camera });
    expect(renderer.currentCamera3d().azimuthDeg).toBeCloseTo(-50, 6);
    // User orbits; next frame with the same baked camera keeps the orbit.
    orbitBy(renderer.orbit, 100, 0);
    const orbited = renderer.currentCamera3d().azimuthDeg;
    renderer.setScene({ ...baseScene, camera3d: camera });
    expect(renderer.currentCamera3d().azimuthDeg).toBeCloseTo(orbited, 9);
    // A changed baked camera re-applies; applySceneCamera resets on demand.
    renderer.setScene({ ...baseScene, camera3d: { ...camera, azimuthDeg: 10 } });
    expect(renderer.currentCamera3d().azimuthDeg).toBeCloseTo(10, 6);
    orbitBy(renderer.orbit, 100, 0);
    renderer.applySceneCamera();
    expect(renderer.currentCamera3d().azimuthDeg).toBeCloseTo(10, 6);
    renderer.dispose();
  });
});
