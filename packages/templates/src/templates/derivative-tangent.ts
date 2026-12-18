import { sampleFunction } from "@manimize/renderer";
import { derivative } from "../math.js";
import { COLORS, axes, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -3.2, xMax: 3.2, yMin: -3.6, yMax: 3.6 };
const PARAMS = [
  { key: "x0", label: "Point x₀", min: -2.4, max: 2.4, step: 0.05, default: 1, tex: "x_0" },
  { key: "sweep", label: "Sweep speed", min: 0, max: 1, step: 0.05, default: 1 },
] as const;

/** f(x) = x³/3 − x — derivative x²−1, nice critical points at ±1. */
export const cubic = (x: number): number => x ** 3 / 3 - x;

export const derivativeTangent = defineTemplate({
  id: "derivative-tangent",
  title: "Derivative as tangent slope",
  description: "Tangent line to f(x)=x³/3−x sweeps along the curve; slope = f′(x₀).",
  params: PARAMS,
  duration: 6,
  texLabels: (p) => [
    "f(x) = \\frac{x^3}{3} - x",
    `f'(${fmt(num(p, "x0"))}) = ${fmt(derivative(cubic, num(p, "x0")))}`,
  ],
  build: (p, t) => {
    // x0 slider is the centre; time sweeps ±1.2 around it (sweep=0 pins it).
    const sweep = num(p, "sweep") * 1.2 * Math.sin((2 * Math.PI * t) / 6);
    const x0 = Math.max(-2.6, Math.min(2.6, num(p, "x0") + sweep));
    const y0 = cubic(x0);
    const slope = derivative(cubic, x0);
    const dx = 1.4;
    return baseScene("derivative-tangent", "Derivative as tangent slope", BOUNDS, 6, true, PARAMS, [
      axes(BOUNDS),
      {
        id: "curve",
        kind: "plot",
        layer: "static",
        points: sampleFunction(cubic, BOUNDS.xMin, BOUNDS.xMax, 240),
        style: { stroke: COLORS.blue, width: 3 },
      },
      {
        id: "tangent",
        kind: "line",
        from: [x0 - dx, y0 - slope * dx],
        to: [x0 + dx, y0 + slope * dx],
        style: { stroke: COLORS.yellow, width: 2.5 },
      },
      {
        id: "secant-drop",
        kind: "line",
        from: [x0, 0],
        to: [x0, y0],
        style: { stroke: COLORS.muted, width: 1, dash: [4, 4] },
      },
      { id: "point", kind: "point", at: [x0, y0], radius: 6, style: { fill: COLORS.red } },
      texLabel("formula", -3, 3.1, "f(x) = \\frac{x^3}{3} - x", COLORS.blue),
      texLabel("slope", -3, 2.55, `x_0 = ${fmt(x0)},\\quad f'(x_0) = ${fmt(slope)}`, COLORS.yellow),
    ]);
  },
});
