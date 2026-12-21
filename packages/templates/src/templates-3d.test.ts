import { describe, expect, it } from "vitest";
import { sceneNeeds3d } from "@manimize/renderer";
import { getTemplate } from "./index.js";
import { helixPoint, helixTangent } from "./templates/helix-3d.js";
import { surfaceHeight } from "./templates/surface-3d.js";

describe("wave-4 3D templates", () => {
  it("surface-3d: mesh count follows resolution slider, palette+camera baked", () => {
    const template = getTemplate("surface-3d");
    const scene = template.createScene({}, 0);
    expect(sceneNeeds3d(scene)).toBe(true);
    expect(scene.palette).toBe("viridis");
    expect(scene.camera3d?.distance).toBeGreaterThan(0);
    const surface = scene.nodes.find((n) => n.kind === "surface3d");
    if (surface?.kind !== "surface3d") throw new Error("surface node missing");
    expect(surface.points).toHaveLength(48 * 48);
    expect(surface.colormap).toBe("viridis");
    const coarse = template.createScene({ resolution: 16 }, 0);
    const coarseSurface = coarse.nodes.find((n) => n.kind === "surface3d");
    expect(coarseSurface?.kind === "surface3d" && coarseSurface.points.length).toBe(256);
    // Deterministic at fixed t; phase moves the surface with t.
    expect(template.createScene({}, 1.5)).toEqual(template.createScene({}, 1.5));
    expect(template.createScene({}, 1.5)).not.toEqual(template.createScene({}, 0));
    expect(surfaceHeight(2, 1, 0, Math.PI / 2, 0)).toBeCloseTo(2);
  });

  it("helix-3d: points stay on the cylinder, tangent is unit and orthogonal-ish", () => {
    const template = getTemplate("helix-3d");
    const scene = template.createScene({ radius: 2, turns: 2, height: 4 }, 2);
    expect(sceneNeeds3d(scene)).toBe(true);
    expect(scene.palette).toBe("colorblind");
    const curve = scene.nodes.find((n) => n.kind === "curve3d");
    if (curve?.kind !== "curve3d") throw new Error("curve node missing");
    for (const point of curve.points) {
      expect(Math.hypot(point[0], point[1])).toBeCloseTo(2, 9);
      expect(point[2]).toBeGreaterThanOrEqual(-2);
      expect(point[2]).toBeLessThanOrEqual(2);
    }
    const tangent = helixTangent(2, 2, 4, 0.25);
    expect(Math.hypot(...tangent)).toBeCloseTo(1, 12);
    const at = helixPoint(2, 2, 4, 0);
    expect(at).toEqual([2, 0, -2]);
    const kinds = scene.nodes.map((n) => n.kind);
    expect(kinds).toContain("points3d");
    expect(kinds).toContain("solid3d");
    expect(kinds).toContain("vector3d");
  });
});
