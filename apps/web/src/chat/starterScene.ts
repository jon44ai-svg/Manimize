import { parseScene, type Scene } from "@manimize/ir";

/** Scene shown before the first generation, so stage/sliders always work. */
export function starterScene(): Scene {
  return parseScene({
    version: 1,
    id: "starter-scene",
    title: "Starter scene — describe what to build",
    size: { width: 960, height: 540 },
    background: "#0f1115",
    parameters: [
      {
        id: "radius",
        label: "Circle radius",
        kind: "number",
        min: 0.5,
        max: 4,
        step: 0.05,
        default: 2,
      },
    ],
    timeline: { duration: 6, tracks: [] },
    nodes: [
      {
        id: "axes",
        kind: "axes",
        xRange: [-8, 8],
        yRange: [-4.5, 4.5],
        xLabel: "x",
        yLabel: "y",
      },
      {
        id: "circle",
        kind: "circle",
        center: [0, 0, 0],
        radius: { param: "radius" },
        style: { stroke: "#7cc4ff", lineWidth: 2.5 },
      },
      {
        id: "radius-vector",
        kind: "vector",
        from: [0, 0, 0],
        to: [1.4, 1.4, 0],
        label: "r",
        style: { stroke: "#ffd479", lineWidth: 2 },
      },
      {
        id: "caption",
        kind: "text",
        content: "Ask the chat for a scene — try “plot sin(x) with an amplitude slider”.",
        transform: { position: [0, -3.9, 0] },
        style: { fill: "#9aa4b2" },
      },
    ],
  });
}
