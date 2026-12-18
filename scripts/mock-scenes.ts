/**
 * Deterministic scene envelopes for the mock LLM and the eval fixture.
 * Scenes follow the authoring IR in packages/ir/src/schema.ts (version 1);
 * no randomness, no clock. Envelope selection lives in mock-envelope.ts.
 */

export type Envelope = Record<string, unknown>;

function param(
  id: string,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
): Envelope {
  return { id, label, kind: "number", min, max, step, default: value };
}

function axes(): Envelope {
  return {
    id: "axes",
    kind: "axes",
    xRange: [-6.5, 6.5],
    yRange: [-3.6, 3.6],
    xLabel: "x",
    yLabel: "y",
    style: { stroke: "#9ca3af", opacity: 1 },
  };
}

function tex(id: string, latex: string): Envelope {
  return {
    id,
    kind: "tex",
    latex,
    fontSize: 0.42,
    transform: { position: [-6, 3, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    style: { fill: "#f9fafb", opacity: 1 },
  };
}

function line(id: string, points: number[][], stroke: string, lineWidth: number): Envelope {
  return { id, kind: "line", points, style: { stroke, opacity: 1, lineWidth } };
}

function circle(id: string, center: number[], radius: unknown, fill: string): Envelope {
  return { id, kind: "circle", center, radius, style: { fill, stroke: fill, opacity: 1 } };
}

function scene(id: string, title: string, parameters: Envelope[], nodes: Envelope[]): Envelope {
  return {
    kind: "scene",
    scene: {
      version: 1,
      id,
      title,
      seed: 0,
      fps: 60,
      size: { width: 960, height: 540 },
      background: "#030712",
      parameters,
      timeline: { duration: 6, tracks: [] },
      nodes,
    },
  };
}

export function sineSceneEnvelope(title: string): Envelope {
  const curve: Envelope = {
    id: "curve",
    kind: "plot",
    expression: "1.6*sin(x)",
    domain: [-6.28, 6.28],
    samples: 256,
    style: { stroke: "#38bdf8", opacity: 1, lineWidth: 3 },
  };
  return scene(
    "mock-sine",
    title,
    [param("amplitude", "Amplitude", 0.2, 3, 0.05, 1.6)],
    [axes(), curve, tex("formula", "f(x) = 1.6\\sin(x)")],
  );
}

export function pendulumSceneEnvelope(): Envelope {
  const parameters = [
    param("length", "Length", 1, 3.6, 0.05, 2.6),
    param("gravity", "Gravity", 1, 25, 0.1, 9.8),
    param("bobRadius", "Bob radius", 0.1, 0.6, 0.01, 0.24),
  ];
  const nodes = [
    axes(),
    line(
      "ceiling",
      [
        [-1.2, 1, 0],
        [1.2, 1, 0],
      ],
      "#9ca3af",
      3,
    ),
    line(
      "rod",
      [
        [0, 1, 0],
        [1.84, -0.84, 0],
      ],
      "#f9fafb",
      2,
    ),
    circle("pivot", [0, 1, 0], 0.06, "#f9fafb"),
    circle("bob", [1.84, -0.84, 0], { param: "bobRadius" }, "#fb923c"),
    tex("equation", "\\ddot{\\theta} = -\\frac{g}{L}\\sin\\theta"),
  ];
  return scene("mock-pendulum", "Pendulum (mock)", parameters, nodes);
}
