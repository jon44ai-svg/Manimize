import type { sceneToFrame } from "./adapter.js";
import type { SceneNode as FrameNode } from "./frame.js";
import type { SceneInput } from "./index.js";

/** Shared wave-4 fixtures for three-d.test.ts / adapt-3d.test.ts. */

/** Pre-wave-4 scene; its hash was captured on base f4ee5dc. */
export const legacyScene: SceneInput = {
  version: 1,
  id: "pendulum",
  title: "Pendulum",
  seed: 42,
  size: { width: 1920, height: 1080 },
  parameters: [
    { id: "length", label: "Length", kind: "number", min: 0.5, max: 3, step: 0.1, default: 1.5 },
  ],
  timeline: {
    duration: 4,
    tracks: [
      {
        id: "fade",
        targetId: "bob",
        property: "opacity",
        keyframes: [
          { time: 0, value: 0 },
          { time: 1, value: 1, easing: "easeOut" },
        ],
      },
    ],
  },
  nodes: [
    { kind: "axes", id: "axes", xRange: [-4, 4], yRange: [-3, 3] },
    { kind: "circle", id: "bob", radius: { param: "length" } },
    { kind: "plot", id: "wave", expression: "sin(x)", domain: [-3.14, 3.14] },
  ],
};

export const scene3d: SceneInput = {
  version: 1,
  id: "surface",
  title: "Surface",
  size: { width: 960, height: 540 },
  background: "#0f1115",
  palette: "viridis",
  camera3d: { azimuthDeg: -50, elevationDeg: 32, distance: 11, target: [0, 0, 0] },
  parameters: [{ id: "amp", label: "Amplitude", kind: "number", min: 0, max: 3, default: 1 }],
  timeline: { duration: 6, tracks: [] },
  nodes: [
    {
      kind: "axes3d",
      id: "axes",
      xRange: [-3, 3],
      yRange: [-3, 3],
      zRange: [-1.5, 1.5],
      xLabel: "x",
      yLabel: "y",
      zLabel: "z",
    },
    {
      kind: "surface3d",
      id: "surf",
      expression: "amp * sin(x) * cos(y)",
      xRange: [-3, 3],
      yRange: [-3, 3],
      resolution: [9, 7],
      colormap: "plasma",
    },
    {
      kind: "curve3d",
      id: "helix",
      xExpression: "cos(t)",
      yExpression: "sin(t)",
      zExpression: "t / 4",
      parameterRange: [0, 12.566],
      samples: 64,
      color: "accent",
    },
    { kind: "vector3d", id: "v", to: [1, 2, 3], label: "v", color: "#ff0000" },
    {
      kind: "line3d",
      id: "l",
      points: [
        [0, 0, 0],
        [1, 1, 1],
      ],
    },
    {
      kind: "points3d",
      id: "pts",
      points: [
        [0, 0, 1],
        [1, 0, 2],
      ],
      values: [0, 10],
      colormap: "mono",
    },
    { kind: "solid3d", id: "ball", shape: "sphere", center: [2, 0, 1], radius: 0.5 },
    { kind: "tex", id: "label", latex: "z = \\sin x \\cos y" },
  ],
};

export function frameNode(frame: ReturnType<typeof sceneToFrame>, id: string): FrameNode {
  const node = frame.nodes.find((n) => n.id === id);
  if (node === undefined) throw new Error(`no frame node "${id}"`);
  return node;
}
