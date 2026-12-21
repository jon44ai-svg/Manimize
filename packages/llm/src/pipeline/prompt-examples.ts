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

export const EXAMPLE_PYTHON_ENVELOPE = {
  kind: "python",
  note: "Bars built with a loop, easier in code than in JSON.",
  code: [
    "class Bars(Scene):",
    "    def construct(self):",
    "        bars = VGroup(*[Rectangle(width=0.5, height=h, color=BLUE).shift(RIGHT * i * 0.7)",
    "                        for i, h in enumerate([1, 2, 3])])",
    "        self.play(LaggedStart(*[Create(b) for b in bars], lag_ratio=0.2))",
    "        self.wait(0.5)",
  ].join("\n"),
};

export const EXAMPLE_EXPLAIN_ENVELOPE = {
  kind: "explain",
  text: "The tangent line touches the curve at exactly one point; its slope there is the derivative f'(x0).",
};

const exampleDiagramScene = (id: string, title: string, expression: string) => ({
  version: 1,
  id,
  title,
  size: { width: 960, height: 540 },
  background: "#0b1020",
  parameters: [],
  timeline: { duration: 6, tracks: [] },
  nodes: [
    { id: "axes", kind: "axes", xRange: [-6.28, 6.28], yRange: [-1.4, 1.4] },
    { id: "curve", kind: "plot", expression, domain: [-6.28, 6.28], samples: 256 },
  ],
});

export const EXAMPLE_ARTIFACT_ENVELOPE = {
  kind: "artifact",
  note: "Sine and cosine side by side, with explanation between them.",
  artifact: {
    title: "Sine vs cosine",
    artifactPrompt: "Keep both diagrams on identical axes for comparison.",
    blocks: [
      {
        kind: "text",
        id: "intro",
        markdown: "Sine and cosine are the same wave, shifted.",
        narration: "Sine and cosine are really the same wave. One is just shifted sideways.",
      },
      {
        kind: "diagram",
        id: "sine",
        title: "Sine",
        scene: exampleDiagramScene("sine", "Sine", "sin(x)"),
      },
      { kind: "text", id: "bridge", markdown: "Cosine starts at its peak instead of zero." },
      {
        kind: "diagram",
        id: "cosine",
        title: "Cosine",
        scene: exampleDiagramScene("cosine", "Cosine", "cos(x)"),
      },
    ],
  },
};
