import { describe, expect, it } from "vitest";
import { parseScene } from "./index.js";
import { sceneToFrame } from "./adapter.js";
import type { SceneNode as FrameNode } from "./frame.js";
import type { Scene, Track } from "./schema.js";
import { easingValue, trackValueAt } from "./timeline.js";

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

describe("easingValue / trackValueAt", () => {
  it("shapes progress per easing and clamps outside [0, 1]", () => {
    expect(easingValue("linear", 0.25)).toBe(0.25);
    expect(easingValue("easeIn", 0.5)).toBe(0.25);
    expect(easingValue("easeOut", 0.5)).toBe(0.75);
    expect(easingValue("easeInOut", 0.5)).toBe(0.5);
    expect(easingValue("smoothstep", 0.5)).toBe(0.5);
    expect(easingValue("step", 0.99)).toBe(0);
    expect(easingValue("step", 1)).toBe(1);
    expect(easingValue("linear", 2)).toBe(1);
    expect(easingValue("linear", -1)).toBe(0);
  });

  it("resolves parameter keyframe values and holds outside the range", () => {
    const track: Track = {
      id: "t",
      targetId: "bob",
      property: "opacity",
      keyframes: [
        { time: 1, value: { param: "level" }, easing: "linear" },
        { time: 3, value: 1, easing: "linear" },
      ],
    };
    const resolve = (value: number | { param: string }): number =>
      typeof value === "number" ? value : 0.2;
    expect(trackValueAt(track, 0, resolve)).toBe(0.2);
    expect(trackValueAt(track, 2, resolve)).toBeCloseTo(0.6);
    expect(trackValueAt(track, 99, resolve)).toBe(1);
  });
});

describe("sceneToFrame timeline tracks", () => {
  const animated = makeScene({
    timeline: {
      duration: 4,
      tracks: [
        {
          id: "fade",
          targetId: "bob",
          property: "opacity",
          keyframes: [
            { time: 0, value: 0 },
            { time: 2, value: 1, easing: "linear" },
          ],
        },
        {
          id: "move",
          targetId: "bob",
          property: "transform.position.x",
          keyframes: [
            { time: 0, value: 0 },
            { time: 2, value: 4, easing: "easeIn" },
          ],
        },
        {
          id: "grow",
          targetId: "bob",
          property: "radius",
          keyframes: [
            { time: 1, value: 1 },
            { time: 3, value: 3, easing: "step" },
          ],
        },
      ],
    },
    nodes: [{ kind: "circle", id: "bob", radius: 1 }],
  });

  it("interpolates opacity/position/radius at t with destination easing", () => {
    const at0 = frameNode(sceneToFrame(animated), "bob"); // two-arg call = t 0
    expect(at0.style?.opacity).toBe(0);
    const at1 = frameNode(sceneToFrame(animated, {}, 1), "bob");
    if (at1.kind !== "circle") throw new Error("bob is not a circle");
    expect(at1.style?.opacity).toBe(0.5);
    expect(at1.center[0]).toBeCloseTo(1); // easeIn: 4 * 0.5^2
    expect(at1.radius).toBe(1); // step holds until the destination keyframe
    const at3 = frameNode(sceneToFrame(animated, {}, 3), "bob");
    if (at3.kind !== "circle") throw new Error("bob is not a circle");
    expect(at3.radius).toBe(3);
    expect(at3.style?.opacity).toBe(1); // holds after last keyframe
    expect(at3.center[0]).toBe(4);
  });

  it("applies scale tracks and does not mutate the authoring scene", () => {
    const scaled = makeScene({
      timeline: {
        duration: 2,
        tracks: [
          {
            id: "zoom",
            targetId: "bob",
            property: "transform.scale.x",
            keyframes: [
              { time: 0, value: 1 },
              { time: 2, value: 3, easing: "linear" },
            ],
          },
        ],
      },
      nodes: [{ kind: "circle", id: "bob", radius: 2 }],
    });
    const bob = frameNode(sceneToFrame(scaled, {}, 1), "bob");
    expect(bob.kind === "circle" && bob.radius).toBe(4); // radius 2 * scale 2
    expect(scaled.nodes[0]?.transform.scale).toEqual([1, 1, 1]);
  });
});
