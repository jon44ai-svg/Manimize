import { describe, expect, it } from "vitest";
import {
  IDENTITY_VIEW,
  MAX_VIEW_SCALE,
  applyViewToFrame,
  panViewByPixels,
  viewedBounds,
  zoomView,
} from "./viewTransform";
import { sceneToFrame } from "@manimize/ir";
import { starterScene } from "./starterScene";

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };

describe("viewTransform", () => {
  it("identity view leaves bounds untouched", () => {
    expect(viewedBounds(BOUNDS, IDENTITY_VIEW)).toEqual(BOUNDS);
  });

  it("zoom shrinks the visible window around the center and clamps", () => {
    const zoomed = viewedBounds(BOUNDS, { offsetX: 0, offsetY: 0, scale: 2 });
    expect(zoomed).toEqual({ xMin: -4, xMax: 4, yMin: -2.25, yMax: 2.25 });
    expect(zoomView(IDENTITY_VIEW, 1000).scale).toBe(MAX_VIEW_SCALE);
  });

  it("dragging right pans the world left; dragging down pans it up", () => {
    const panned = panViewByPixels(IDENTITY_VIEW, BOUNDS, 80, 45, 800, 450);
    expect(panned.offsetX).toBeCloseTo(-1.6);
    expect(panned.offsetY).toBeCloseTo(0.9);
  });

  it("applyViewToFrame moves axes bounds with frame bounds", () => {
    const frame = sceneToFrame(starterScene(), {});
    const viewed = applyViewToFrame(frame, { offsetX: 1, offsetY: 0, scale: 2 });
    expect(viewed.bounds.xMin).toBeCloseTo(frame.bounds.xMin / 2 + 1);
    const axes = viewed.nodes.find((node) => node.kind === "axes");
    expect(axes?.kind).toBe("axes");
    if (axes?.kind === "axes") {
      expect(axes.bounds).toEqual(viewed.bounds);
    }
  });
});
