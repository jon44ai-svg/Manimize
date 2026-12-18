import { sampleFunction } from "@manimize/renderer";
import { integral } from "../math.js";
import { COLORS, axes, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -0.6, xMax: 6.8, yMin: -1.6, yMax: 2.2 };
const PARAMS = [
  { key: "a", label: "Lower bound", min: 0, max: 3, step: 0.1, default: 0.5, tex: "a" },
  { key: "b", label: "Upper bound", min: 3.2, max: 6.28, step: 0.1, default: 5, tex: "b" },
  { key: "n", label: "Riemann rectangles", min: 2, max: 60, step: 1, default: 12, tex: "n" },
] as const;

const f = (x: number): number => Math.sin(x) + 0.6;

export const integralArea = defineTemplate({
  id: "integral-area",
  title: "Integral as area",
  description:
    "Riemann rectangles converge to ∫ₐᵇ (sin x + 0.6) dx as n grows; fill sweeps in over time.",
  params: PARAMS,
  duration: 5,
  texLabels: (p) => [
    `\\int_{${fmt(num(p, "a"), 1)}}^{${fmt(num(p, "b"), 1)}} (\\sin x + 0.6)\\,dx \\approx ${fmt(integral(f, num(p, "a"), num(p, "b")))}`,
  ],
  build: (p, t) => {
    const a = num(p, "a"),
      b = num(p, "b"),
      n = Math.round(num(p, "n"));
    // Floor at 1% so bars bounds never degenerate at t=0.
    const sweepB = a + (b - a) * Math.max(0.01, Math.min(1, t / 3));
    const area = integral(f, a, sweepB);
    // Riemann bars as a bars node spanning [a, sweepB].
    const width = (sweepB - a) / n;
    const items = Array.from({ length: n }, (_, i) => ({
      value: f(a + (i + 0.5) * width),
      color: COLORS.green,
    }));
    return baseScene("integral-area", "Integral as area", BOUNDS, 5, true, PARAMS, [
      axes(BOUNDS),
      {
        id: "riemann",
        kind: "bars",
        bounds: { xMin: a, xMax: sweepB, yMin: BOUNDS.yMin, yMax: BOUNDS.yMax },
        items,
        style: { fill: COLORS.green, opacity: 0.55 },
      },
      {
        id: "fill",
        kind: "plot",
        fillToZero: true,
        points: sampleFunction(f, a, sweepB, 160),
        style: { stroke: COLORS.green, fill: COLORS.green, width: 1, opacity: 0.35 },
      },
      {
        id: "curve",
        kind: "plot",
        layer: "static",
        points: sampleFunction(f, 0, 6.28, 240),
        style: { stroke: COLORS.blue, width: 3 },
      },
      texLabel(
        "formula",
        -0.3,
        1.9,
        `\\int_{${fmt(a, 1)}}^{${fmt(sweepB, 1)}} (\\sin x + 0.6)\\,dx \\approx ${fmt(area)}`,
        COLORS.green,
      ),
      texLabel("n", -0.3, 1.45, `n = ${n}`, COLORS.muted, 16),
    ]);
  },
});
