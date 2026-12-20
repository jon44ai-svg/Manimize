import { parseScene, type Scene } from "@manimize/ir";
import type { Artifact } from "./artifactTypes";

/**
 * Dev/e2e fixture only: served by the adapter solely behind
 * ?artifactSample=1 so the artifact UI can be exercised before stream
 * C's conversation.artifact exists. Never a production default.
 */

function circleScene(): Scene {
  return parseScene({
    version: 1,
    id: "sample-circle",
    title: "Unit circle",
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
      { id: "axes", kind: "axes", xRange: [-8, 8], yRange: [-4.5, 4.5], xLabel: "x", yLabel: "y" },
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
    ],
  });
}

function orbitScene(): Scene {
  return parseScene({
    version: 1,
    id: "sample-orbit",
    title: "Orbit radius",
    size: { width: 960, height: 540 },
    background: "#0f1115",
    parameters: [
      {
        id: "orbit",
        label: "Orbit radius",
        kind: "number",
        min: 1,
        max: 4,
        step: 0.05,
        default: 3,
      },
    ],
    timeline: { duration: 8, tracks: [] },
    nodes: [
      { id: "axes", kind: "axes", xRange: [-8, 8], yRange: [-4.5, 4.5], xLabel: "x", yLabel: "y" },
      {
        id: "orbit-circle",
        kind: "circle",
        center: [0, 0, 0],
        radius: { param: "orbit" },
        style: { stroke: "#9fe8b1", lineWidth: 2.5 },
      },
      {
        id: "caption",
        kind: "text",
        content: "Drag the orbit radius slider.",
        transform: { position: [0, -3.9, 0] },
        style: { fill: "#9aa4b2" },
      },
    ],
  });
}

export function sampleArtifact(): Artifact {
  const now = new Date().toISOString();
  return {
    id: "sample-artifact",
    title: "Circles, explained",
    prompt: "Keep explanations short and always label the radius.",
    createdAt: now,
    updatedAt: now,
    blocks: [
      {
        kind: "text",
        id: "sample-intro",
        markdown:
          "## Why circles?\n\nA circle is every point at distance $r$ from a center. " +
          "The **radius** slider below changes $r$ live.",
      },
      { kind: "diagram", id: "sample-diagram-circle", title: "Unit circle", scene: circleScene() },
      {
        kind: "text",
        id: "sample-middle",
        markdown:
          "The circumference grows linearly with the radius:\n\n$$C = 2\\pi r$$\n\n" +
          "Doubling $r$ doubles $C$ — try it on the orbit diagram.",
      },
      { kind: "diagram", id: "sample-diagram-orbit", title: "Orbit radius", scene: orbitScene() },
      {
        kind: "text",
        id: "sample-outro",
        markdown: "Next: ask the chat to add a tangent line, or edit this text block.",
      },
    ],
  };
}
