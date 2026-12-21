import { describe, expect, it } from "vitest";
import { sceneToFrame } from "./adapter.js";
import { isFrameScene } from "./frame.js";
import { parseScene } from "./index.js";
import { frameNode, scene3d } from "./three-d-fixture.js";

describe("sceneToFrame 3D sampling", () => {
  it("samples surface/curve deterministically; palette+camera pass through", () => {
    const scene = parseScene(scene3d);
    const a = sceneToFrame(scene, {}, 2.5);
    const b = sceneToFrame(scene, {}, 2.5);
    expect(a).toEqual(b);
    expect(isFrameScene(a)).toBe(true);
    expect(a.palette).toBe("viridis");
    expect(a.camera3d).toEqual(scene3d.camera3d);
    expect(a.bounds).toEqual({ xMin: -3, xMax: 3, yMin: -3, yMax: 3 });
    const surf = frameNode(a, "surf");
    if (surf.kind !== "surface3d") throw new Error("surf kind");
    expect(surf.points).toHaveLength(63);
    expect(surf.columns).toBe(9);
    expect(surf.colormap).toBe("plasma");
    expect(surf.valueRange[0]).toBeLessThan(-0.9);
    expect(surf.valueRange[1]).toBeGreaterThan(0.9);
    const helix = frameNode(a, "helix");
    if (helix.kind !== "curve3d") throw new Error("helix kind");
    expect(helix.points).toHaveLength(64);
    expect(helix.color).toBe("#fde725"); // accent token under viridis
    const vector = frameNode(a, "v");
    expect(vector.color).toBe("#ff0000");
    const pts = frameNode(a, "pts");
    if (pts.kind !== "points3d") throw new Error("pts kind");
    expect(pts.valueRange).toEqual([0, 10]);
    // Slider value re-samples the surface (amp 0 => flat).
    const flat = frameNode(sceneToFrame(scene, { amp: 0 }), "surf");
    if (flat.kind !== "surface3d") throw new Error("flat kind");
    expect(flat.valueRange).toEqual([0, 0]);
  });

  it("non-finite surface samples become null holes, not crashes", () => {
    const scene = parseScene({
      ...scene3d,
      nodes: [
        {
          kind: "surface3d",
          id: "s",
          expression: "1 / (x * x + y * y)",
          xRange: [-1, 1],
          yRange: [-1, 1],
          resolution: [3, 3],
        },
      ],
    });
    const surf = frameNode(sceneToFrame(scene), "s");
    if (surf.kind !== "surface3d") throw new Error("surf kind");
    expect(surf.points[4]).toBeNull();
    expect(surf.values[4]).toBeNull();
    expect(isFrameScene(sceneToFrame(scene))).toBe(true);
  });
});
