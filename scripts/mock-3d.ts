/** Wave-4 mock fixtures: valid-per-new-schema 3D + semantic-colour
 * scenes. Selection matches the request paragraph only. */
import type { Envelope } from "./mock-scenes.js";
const camera3d = { azimuthDeg: -35, elevationDeg: 25, distance: 12 };
function scene(id: string, title: string, extra: Envelope, nodes: Envelope[]): Envelope {
  const base = { version: 1, id, title, seed: 0, fps: 60, background: "#0b1020" };
  const size = { width: 960, height: 540 };
  const timeline = { duration: 6, tracks: [] };
  return { kind: "scene", scene: { ...base, size, parameters: [], timeline, ...extra, nodes } };
}
function param(id: string, label: string): Envelope {
  return { id, label, kind: "number", min: 0.2, max: 2, step: 0.1, default: 1 };
}
function axes3d(range: number): Envelope {
  const r: [number, number] = [-range, range];
  const labels = { xLabel: "x", yLabel: "y", zLabel: "z" };
  return { id: "axes", kind: "axes3d", xRange: r, yRange: r, zRange: r, ...labels };
}
export function surface3dEnvelope(): Envelope {
  const surface: Envelope = {
    id: "surface",
    kind: "surface3d",
    expression: "amp*sin(x)*cos(y)",
    xDomain: [-3, 3],
    yDomain: [-3, 3],
    samples: 48,
    colormap: "viridis",
  };
  const label = { id: "label", kind: "tex", latex: "z = \\sin(x)\\cos(y)", fontSize: 0.42 };
  const extra = { palette: "viridis", camera3d, parameters: [param("amp", "Amplitude")] };
  return scene("mock-surface3d", "Surface z = f(x, y) (mock)", extra, [axes3d(3), surface, label]);
}
export function vector3dEnvelope(): Envelope {
  const vector = (id: string, to: number[], color: string, label: string): Envelope => {
    return { id, kind: "vector3d", from: [0, 0, 0], to, color, label };
  };
  const tips = {
    id: "tips",
    kind: "points3d",
    points: [
      [2, 0, 0],
      [0, 2, 1],
    ],
    radius: 0.08,
  };
  const nodes = [
    axes3d(3),
    vector("a", [2, 0, 0], "#0072b2", "a"),
    vector("b", [0, 2, 1], "#e69f00", "b"),
    vector("cross", [0, -2, 4], "#009e73", "a x b"),
    tips,
  ];
  const title = "Vectors in 3D space and their cross product (mock)";
  return scene("mock-vectors3d", title, { palette: "colorblind", camera3d }, nodes);
}
export function solidCurve3dEnvelope(): Envelope {
  const helix: Envelope = {
    id: "helix",
    kind: "curve3d",
    xExpression: "radius*cos(t)",
    yExpression: "radius*sin(t)",
    zExpression: "t/4 - 1.5",
    domain: [0, 12.56],
    samples: 256,
    color: "#f0f921",
  };
  const ball = {
    id: "ball",
    kind: "solid3d",
    shape: "sphere",
    center: [0, 0, 0],
    radius: 0.7,
    color: "#cc4778",
  };
  const rod = {
    id: "rod",
    kind: "line3d",
    points: [
      [0, 0, -2],
      [0, 0, 2],
    ],
    color: "#9ca3af",
  };
  const extra = { palette: "plasma", camera3d, parameters: [param("radius", "Radius")] };
  const title = "Helix curve3d around a solid sphere in 3D (mock)";
  return scene("mock-solid-curve3d", title, extra, [axes3d(3), helix, ball, rod]);
}
export function colorSemanticEnvelope(): Envelope {
  const plot = (id: string, expression: string, color: string): Envelope => {
    const style = { stroke: color, lineWidth: 3 };
    return { id, kind: "plot", expression, domain: [-6.28, 6.28], samples: 256, color, style };
  };
  const axes = {
    id: "axes",
    kind: "axes",
    xRange: [-6.5, 6.5],
    yRange: [-2.5, 2.5],
    xLabel: "x",
    yLabel: "y",
  };
  const legend = {
    id: "legend",
    kind: "tex",
    latex: "\\text{blue sine, orange cosine, green double}",
    fontSize: 0.4,
  };
  const nodes = [
    axes,
    plot("sine", "amp*sin(x)", "#0072b2"),
    plot("cosine", "amp*cos(x)", "#e69f00"),
    plot("sine2", "amp*sin(2*x)/2", "#009e73"),
    legend,
  ];
  const extra = { palette: "colorblind", parameters: [param("amp", "Amplitude")] };
  const title = "Color categories on a colourblind-safe palette (mock)";
  return scene("mock-color-categories", title, extra, nodes);
}
const hasAny = (text: string, markers: readonly string[]): boolean =>
  markers.some((marker) => text.includes(marker));
const SURFACE_MARKERS = [
  "colormap",
  "color map",
  "colour map",
  "surface",
  "saddle",
  "multivariable",
];
const VECTOR_MARKERS = ["cross product", "vectors in 3d", "3d vectors", "vectors in space"];
const SOLID_MARKERS = ["helix", "solid", "sphere", "cone", "cylinder", "curve3d"];
const COLOR_MARKERS = [
  "colorblind",
  "colourblind",
  "color categories",
  "colour categories",
  "distinct colors",
  "distinct colours",
  "semantic color",
  "semantic colour",
];
/** 3D / colour scene fixtures; null when the request is not wave-4. */
export function wave4SceneEnvelopeForPrompt(text: string): Envelope | null {
  if (hasAny(text, SURFACE_MARKERS)) return surface3dEnvelope();
  if (hasAny(text, VECTOR_MARKERS)) return vector3dEnvelope();
  if (hasAny(text, SOLID_MARKERS)) return solidCurve3dEnvelope();
  if (hasAny(text, COLOR_MARKERS)) return colorSemanticEnvelope();
  if (text.includes("3d")) return surface3dEnvelope();
  return null;
}
