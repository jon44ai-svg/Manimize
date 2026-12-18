/**
 * Few-shot envelope examples embedded in the system prompt. The scene
 * example must stay valid against @manimize/ir validateScene (tested) and
 * puts nodes last so streamed partial output can render early.
 */

export const EXAMPLE_SCENE_ENVELOPE = {
  kind: "scene",
  scene: {
    version: 1,
    id: "sine-wave",
    title: "Sine wave with adjustable frequency",
    size: { width: 1280, height: 720 },
    background: "#0b1020",
    parameters: [
      { id: "freq", label: "Frequency", kind: "number", min: 0.2, max: 4, step: 0.1, default: 1 },
    ],
    timeline: {
      duration: 6,
      tracks: [
        {
          id: "fade-in",
          targetId: "curve",
          property: "opacity",
          keyframes: [
            { time: 0, value: 0, easing: "easeOut" },
            { time: 1.5, value: 1 },
          ],
        },
      ],
    },
    nodes: [
      {
        id: "axes",
        kind: "axes",
        xRange: [-6.28, 6.28],
        yRange: [-1.4, 1.4],
        xLabel: "x",
        yLabel: "y",
      },
      {
        id: "curve",
        kind: "plot",
        expression: "sin(freq * x)",
        domain: [-6.28, 6.28],
        samples: 512,
        style: { stroke: "#58c4dd", lineWidth: 3 },
      },
      { id: "label", kind: "tex", latex: "y = \\sin(\\omega x)", fontSize: 0.6 },
    ],
  },
};

export const EXAMPLE_PATCH_ENVELOPE = {
  kind: "patch",
  note: "Make the curve gold and widen the frequency slider.",
  ops: [
    { op: "replace", path: "/nodes/1/style/stroke", value: "#ffd166" },
    { op: "replace", path: "/parameters/0/max", value: 6 },
    {
      op: "add",
      path: "/nodes/-",
      value: {
        id: "origin",
        kind: "circle",
        center: [0, 0, 0],
        radius: 0.08,
        style: { fill: "#ffffff" },
      },
    },
  ],
};

export const EXAMPLE_EXPLAIN_ENVELOPE = {
  kind: "explain",
  text: "The tangent line touches the curve at exactly one point; its slope there is the derivative f'(x0).",
};
