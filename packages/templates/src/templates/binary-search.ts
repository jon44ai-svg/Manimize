import { binarySearchTrace } from "../math.js";
import { COLORS, baseScene, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const PARAMS = [
  { key: "n", label: "Elements", min: 7, max: 31, step: 2, default: 15, tex: "n" },
  { key: "targetIndex", label: "Target position", min: 0, max: 30, step: 1, default: 10 },
] as const;

/** Sorted distinct values: 2,5,8,… (step 3) so labels stay readable. */
export const searchValues = (n: number): number[] => Array.from({ length: n }, (_, i) => 2 + i * 3);

export const binarySearch = defineTemplate({
  id: "binary-search",
  title: "Binary search",
  description: "Halving search over sorted bars; lo/mid/hi window highlighted.",
  params: PARAMS,
  duration: 6,
  loop: false,
  texLabels: () => ["O(\\log_2 n)"],
  build: (p, t) => {
    const n = Math.round(num(p, "n"));
    const values = searchValues(n);
    const targetIdx = Math.min(n - 1, Math.round(num(p, "targetIndex")));
    const target = values[targetIdx] ?? 0;
    const trace = binarySearchTrace(values, target);
    const idx = Math.min(trace.length - 1, Math.floor((t / 6) * trace.length));
    const step = trace[idx];
    const maxV = values[values.length - 1] ?? 10;
    const bounds = { xMin: 0, xMax: n, yMin: -maxV * 0.16, yMax: maxV * 1.22 };
    const items = values.map((value, i) => {
      const inWindow = step ? i >= step.lo && i <= step.hi : true;
      const isMid = step?.mid === i;
      return {
        value,
        color: isMid
          ? step?.found
            ? COLORS.green
            : COLORS.yellow
          : inWindow
            ? COLORS.blue
            : "rgba(88,196,221,0.25)",
        highlighted: isMid,
      };
    });
    return baseScene("binary-search", "Binary search", bounds, 6, false, PARAMS, [
      {
        id: "bars",
        kind: "bars",
        bounds,
        items,
        valueLabels: n <= 17,
        style: { fill: COLORS.blue, fontSize: 12 },
      },
      ...(step
        ? [
            {
              id: "lo",
              kind: "text" as const,
              at: [step.lo + 0.5, -maxV * 0.1] as const,
              text: "lo",
              style: { fill: COLORS.muted, fontSize: 14 },
            },
            {
              id: "mid",
              kind: "text" as const,
              at: [step.mid + 0.5, -maxV * 0.1] as const,
              text: "mid",
              style: { fill: COLORS.yellow, fontSize: 14 },
            },
            {
              id: "hi",
              kind: "text" as const,
              at: [step.hi + 0.5, -maxV * 0.1] as const,
              text: "hi",
              style: { fill: COLORS.muted, fontSize: 14 },
            },
          ]
        : []),
      texLabel("complexity", 0.2, maxV * 1.14, "O(\\log_2 n)", COLORS.yellow),
      texLabel(
        "target",
        0.2,
        maxV * 1.02,
        step?.found
          ? `\\text{found } ${target} \\text{ at index } ${step.mid}`
          : `\\text{target} = ${target},\\quad \\text{step } ${idx + 1} / ${trace.length}`,
        step?.found ? COLORS.green : COLORS.muted,
        16,
      ),
    ]);
  },
});
