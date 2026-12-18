import { easeInOut, sampleFunction } from "@manimize/renderer";
import { COLORS, axes, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -6.5, xMax: 6.5, yMin: -3.6, yMax: 3.6 };
const PARAMS = [
  { key: "a", label: "Amplitude", min: 0.2, max: 3, step: 0.05, default: 1.6, tex: "a" },
  { key: "b", label: "Frequency", min: 0.2, max: 3, step: 0.05, default: 1, tex: "b" },
  {
    key: "c",
    label: "Phase",
    min: -3.14,
    max: 3.14,
    step: 0.05,
    default: 0,
    unit: "rad",
    tex: "c",
  },
] as const;

const tex = (p: Record<string, number>): string =>
  `f(x) = ${fmt(num(p, "a"))}\\,\\sin(${fmt(num(p, "b"))}x ${num(p, "c") >= 0 ? "+" : "-"} ${fmt(Math.abs(num(p, "c")))})`;

export const functionPlot = defineTemplate({
  id: "function-plot",
  title: "Function plot",
  description: "Plot a·sin(bx+c) with a left-to-right reveal.",
  params: PARAMS,
  duration: 4,
  texLabels: (p) => [tex(p)],
  build: (p, t) => {
    const f = (x: number): number => num(p, "a") * Math.sin(num(p, "b") * x + num(p, "c"));
    const reveal = easeInOut(Math.min(1, t / 2.5));
    const xEnd = BOUNDS.xMin + (BOUNDS.xMax - BOUNDS.xMin) * reveal;
    const points = sampleFunction(f, BOUNDS.xMin, xEnd, 240);
    const tip = points[points.length - 1];
    return baseScene("function-plot", "Function plot", BOUNDS, 4, true, PARAMS, [
      axes(BOUNDS),
      { id: "curve", kind: "plot", points, style: { stroke: COLORS.blue, width: 3 } },
      ...(tip
        ? [
            {
              id: "tip",
              kind: "point" as const,
              at: tip,
              radius: 5,
              style: { fill: COLORS.yellow },
            },
          ]
        : []),
      texLabel("formula", -6.2, 3.1, tex(p), COLORS.blue),
    ]);
  },
});
