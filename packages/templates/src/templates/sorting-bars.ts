import { bubbleSortTrace, seededValues } from "../math.js";
import { COLORS, baseScene, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const PARAMS = [
  { key: "n", label: "Bars", min: 5, max: 24, step: 1, default: 12, tex: "n" },
  { key: "seed", label: "Seed", min: 1, max: 999, step: 1, default: 7 },
] as const;

export const sortingBars = defineTemplate({
  id: "sorting-bars",
  title: "Bubble sort",
  description: "Bubble sort over seeded bars; compared pair highlighted, swaps in red.",
  params: PARAMS,
  duration: 8,
  loop: false,
  texLabels: () => ["O(n^2)"],
  build: (p, t) => {
    const n = Math.round(num(p, "n"));
    const trace = bubbleSortTrace(seededValues(n, Math.round(num(p, "seed"))));
    const idx = Math.min(trace.length - 1, Math.floor((t / 8) * trace.length));
    const step = trace[idx] ?? trace[trace.length - 1];
    const bounds = { xMin: 0, xMax: n, yMin: -1.6, yMax: 11.5 };
    const items = (step?.values ?? []).map((value, i) => {
      const compared = step?.compared?.includes(i) ?? false;
      return {
        value,
        color: compared ? (step?.swapped ? COLORS.red : COLORS.yellow) : COLORS.blue,
        highlighted: compared,
      };
    });
    const done = idx >= trace.length - 1;
    return baseScene("sorting-bars", "Bubble sort", bounds, 8, false, PARAMS, [
      {
        id: "bars",
        kind: "bars",
        bounds,
        items,
        valueLabels: true,
        style: { fill: COLORS.blue, fontSize: 13 },
      },
      texLabel("complexity", 0.2, 11, "O(n^2)", COLORS.yellow),
      texLabel(
        "step",
        0.2,
        10.2,
        done ? "\\text{sorted}" : `\\text{step } ${idx} / ${trace.length - 1}`,
        COLORS.muted,
        16,
      ),
    ]);
  },
});
