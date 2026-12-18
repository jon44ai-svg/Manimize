import type { SceneNode } from "@manimize/ir/frame";
import { clamp01, easeInOut } from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * Scaling Laws for Neural Language Models — Kaplan et al. 2020
 * (arXiv:2001.08361). Loss falls as a power law in model size N, data D
 * and compute C, so on log-log axes each law is a straight line:
 *   L(N) = (8.8e13 / N)^0.076,  L(D) = (5.4e13 / D)^0.095,
 *   L(C) = (2.71e8 / C)^0.050   (C in PF-days).
 * Compute-optimal allocation spends extra compute mostly on a bigger
 * model: N_opt ~ C^0.73, D_opt ~ C^0.27. Diminishing returns: doubling
 * compute only multiplies loss by 2^-0.050 ~ 0.966.
 */
const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 11;

const PARAMS = [
  {
    key: "computeExp",
    label: "Compute budget (log10 PF-days)",
    min: 0,
    max: 7,
    step: 0.1,
    default: 3,
    tex: "\\log_{10} C",
  },
  {
    key: "modelExp",
    label: "Model size (log10 params)",
    min: 6,
    max: 12,
    step: 0.1,
    default: 9,
    tex: "\\log_{10} N",
  },
  {
    key: "dataExp",
    label: "Data size (log10 tokens)",
    min: 7,
    max: 13,
    step: 0.1,
    default: 10,
    tex: "\\log_{10} D",
  },
] as const;

/** Kaplan power laws. Exponents are the paper's; loss is cross-entropy. */
const lossN = (logN: number): number => Math.pow(10, (Math.log10(8.8e13) - logN) * 0.076);
const lossD = (logD: number): number => Math.pow(10, (Math.log10(5.4e13) - logD) * 0.095);
const lossC = (logC: number): number => Math.pow(10, (Math.log10(2.71e8) - logC) * 0.05);
/** Compute-optimal allocation (proportionalities from the paper). */
const logNOpt = (logC: number): number => 7.6 + 0.73 * logC;
const logDOpt = (logC: number): number => 9.2 + 0.27 * logC;

const phase = (t: number, start: number, end: number): number =>
  easeInOut(clamp01((t - start) / (end - start)));

/* Left plot: x = decades of resource (0..8), y = log10 L in [-0.15, 0.85]. */
const lx = (decades: number): number => -7.3 + (decades / 8) * 7.1;
const ly = (logL: number): number => -2.6 + ((logL + 0.15) / 1.0) * 5.3;
/* Right plot: frontier, log10 N_opt in [7,13] -> x, log10 D_opt in [8.8,11.4] -> y. */
const fx = (logN: number): number => 1.1 + ((logN - 7) / 6) * 6.2;
const fy = (logD: number): number => -0.6 + ((logD - 8.8) / 2.6) * 3.4;

interface Law {
  readonly id: string;
  readonly color: string;
  readonly label: string;
  /** log10 L at `decades` past the law's base resource. */
  readonly logL: (decades: number) => number;
  readonly labelY: number;
}
const LAWS: readonly Law[] = [
  {
    id: "law-d",
    color: COLORS.green,
    label: "L(D)\\propto D^{-0.095}",
    logL: (d) => Math.log10(lossD(7 + d)),
    labelY: 3.05,
  },
  {
    id: "law-n",
    color: COLORS.blue,
    label: "L(N)\\propto N^{-0.076}",
    logL: (d) => Math.log10(lossN(6 + d)),
    labelY: 2.6,
  },
  {
    id: "law-c",
    color: COLORS.orange,
    label: "L(C)\\propto C^{-0.050}",
    logL: (d) => Math.log10(lossC(d)),
    labelY: 2.15,
  },
];

export const paperScaling = defineTemplate({
  id: "paper-scaling",
  title: "Scaling laws (Kaplan et al. 2020)",
  description:
    "Kaplan et al. 2020, arXiv:2001.08361: L(N), L(D), L(C) power laws are straight lines " +
    "on log-log axes; compute-optimal N ~ C^0.73, D ~ C^0.27; diminishing returns.",
  params: PARAMS,
  duration: DURATION,
  loop: true,
  texLabels: (p) => {
    const logC = num(p, "computeExp");
    return [
      "L(N)=\\left(\\frac{8.8\\times10^{13}}{N}\\right)^{0.076},\\quad L(D)=\\left(\\frac{5.4\\times10^{13}}{D}\\right)^{0.095},\\quad L(C)=\\left(\\frac{2.71\\times10^{8}}{C}\\right)^{0.050}",
      `N_{\\mathrm{opt}}\\propto C^{0.73},\\quad D_{\\mathrm{opt}}\\propto C^{0.27}\\quad\\Rightarrow\\quad \\log_{10}N_{\\mathrm{opt}}\\approx ${fmt(logNOpt(logC), 1)},\\ \\log_{10}D_{\\mathrm{opt}}\\approx ${fmt(logDOpt(logC), 1)}`,
      `L\\approx ${fmt(lossC(logC))}\\ \\text{at } C=10^{${fmt(logC, 1)}}\\ \\mathrm{PF\\text{-}days};\\quad 2\\times C \\Rightarrow L\\times 2^{-0.050}\\approx 0.966`,
    ];
  },
  build: (p, t) => {
    const logC = num(p, "computeExp");
    const logN = num(p, "modelExp");
    const logD = num(p, "dataExp");
    const nodes: SceneNode[] = [];

    nodes.push(
      texLabel(
        "title",
        -7.7,
        4.05,
        "\\text{Scaling laws: power laws are straight on log--log}",
        COLORS.fg,
        20,
      ),
      {
        id: "panel-left",
        kind: "rect",
        layer: "static",
        at: [-3.75, 0.05],
        width: 7.9,
        height: 6.7,
        style: { fill: "rgba(88,196,221,0.04)", stroke: COLORS.muted, width: 1 },
      },
      {
        id: "panel-right",
        kind: "rect",
        layer: "static",
        at: [4.15, 1.15],
        width: 7.1,
        height: 4.5,
        style: { fill: "rgba(255,159,67,0.04)", stroke: COLORS.muted, width: 1 },
      },
      /* Log-log gridlines: one per decade, evenly spaced — the whole point. */
      ...Array.from({ length: 9 }, (_, d): SceneNode => ({
        id: `grid-x-${d}`,
        kind: "line",
        layer: "static",
        from: [lx(d), ly(-0.15)],
        to: [lx(d), ly(0.85)],
        style: { stroke: COLORS.muted, width: 1, opacity: 0.22 },
      })),
      {
        id: "axis-x",
        kind: "line",
        layer: "static",
        from: [lx(0), ly(-0.15)],
        to: [lx(8), ly(-0.15)],
        style: { stroke: COLORS.muted, width: 1.5 },
      },
      {
        id: "axis-y",
        kind: "line",
        layer: "static",
        from: [lx(0), ly(-0.15)],
        to: [lx(0), ly(0.85)],
        style: { stroke: COLORS.muted, width: 1.5 },
      },
      texLabel(
        "axis-x-label",
        -5.6,
        -3.15,
        "\\log_{10}(\\text{resource})\\ \\text{[decades]}",
        COLORS.muted,
        15,
      ),
      texLabel("axis-y-label", -7.55, 3.15, "\\log_{10} L", COLORS.muted, 15),
    );

    /* The three laws draw themselves, staggered; each is exactly straight. */
    LAWS.forEach((law, i) => {
      const reveal = phase(t, 0.3 + i * 0.9, 3.6 + i * 0.9);
      const decades = 8 * reveal;
      const points: (readonly [number, number])[] = [];
      for (let s = 0; s <= 40; s++) {
        const d = (decades * s) / 40;
        points.push([lx(d), ly(law.logL(d))]);
      }
      nodes.push(
        { id: law.id, kind: "plot", points, style: { stroke: law.color, width: 3 } },
        {
          id: `${law.id}-tip`,
          kind: "point",
          at: [lx(decades), ly(law.logL(decades))],
          radius: 5,
          style: { fill: law.color },
        },
        texLabel(`${law.id}-label`, -1.55, law.labelY, law.label, law.color, 16),
      );
    });

    /* Slider readouts pinned to the laws: where your N / D / C sit. */
    const markers = [
      {
        id: "mark-n",
        color: COLORS.blue,
        decades: logN - 6,
        logL: Math.log10(lossN(logN)),
        text: `L(N)\\approx ${fmt(lossN(logN))}`,
      },
      {
        id: "mark-d",
        color: COLORS.green,
        decades: logD - 7,
        logL: Math.log10(lossD(logD)),
        text: `L(D)\\approx ${fmt(lossD(logD))}`,
      },
      {
        id: "mark-c",
        color: COLORS.orange,
        decades: logC,
        logL: Math.log10(lossC(logC)),
        text: `L(C)\\approx ${fmt(lossC(logC))}`,
      },
    ] as const;
    markers.forEach((m, i) => {
      nodes.push(
        {
          id: m.id,
          kind: "circle",
          center: [lx(m.decades), ly(m.logL)],
          radius: 0.13,
          style: { stroke: m.color, width: 2.5 },
        },
        texLabel(`${m.id}-label`, -7.35 + i * 2.55, -3.75, m.text, m.color, 15),
      );
    });

    /* Compute frontier: optimal (N, D) as budget grows; point rides it
       from small compute up to the slider's budget, then holds. */
    const frontier: (readonly [number, number])[] = [];
    for (let s = 0; s <= 40; s++) {
      const c = (7 * s) / 40;
      frontier.push([fx(logNOpt(c)), fy(logDOpt(c))]);
    }
    const ride = phase(t, 3.2, 9.2);
    const rideC = logC * ride;
    const optAt: readonly [number, number] = [fx(logNOpt(rideC)), fy(logDOpt(rideC))];
    const userAt: readonly [number, number] = [fx(logN), fy(logD)];
    nodes.push(
      texLabel("frontier-title", 0.85, 3.05, "\\text{compute-optimal frontier}", COLORS.orange, 16),
      {
        id: "frontier",
        kind: "plot",
        points: frontier,
        style: { stroke: COLORS.orange, width: 2.5, dash: [7, 5] },
      },
      {
        id: "frontier-axis-x",
        kind: "line",
        layer: "static",
        from: [fx(7), fy(8.8)],
        to: [fx(13), fy(8.8)],
        style: { stroke: COLORS.muted, width: 1.5 },
      },
      {
        id: "frontier-axis-y",
        kind: "line",
        layer: "static",
        from: [fx(7), fy(8.8)],
        to: [fx(7), fy(11.4)],
        style: { stroke: COLORS.muted, width: 1.5 },
      },
      texLabel("frontier-x-label", 5.6, -0.95, "\\log_{10} N", COLORS.muted, 14),
      texLabel("frontier-y-label", 0.8, 2.55, "\\log_{10} D", COLORS.muted, 14),
      /* Dashed guides from the riding point to both axes. */
      {
        id: "guide-x",
        kind: "line",
        from: optAt,
        to: [optAt[0], fy(8.8)],
        style: { stroke: COLORS.yellow, width: 1, dash: [3, 4], opacity: 0.7 },
      },
      {
        id: "guide-y",
        kind: "line",
        from: optAt,
        to: [fx(7), optAt[1]],
        style: { stroke: COLORS.yellow, width: 1, dash: [3, 4], opacity: 0.7 },
      },
      {
        id: "opt-halo",
        kind: "circle",
        center: optAt,
        radius: 0.2 + 0.05 * Math.sin(t * 3),
        style: { stroke: COLORS.yellow, width: 1.5, opacity: 0.6 },
      },
      { id: "opt-point", kind: "point", at: optAt, radius: 6, style: { fill: COLORS.yellow } },
      texLabel(
        "opt-label",
        Math.min(optAt[0] + 0.25, 5.2),
        optAt[1] + 0.28,
        `N_{\\mathrm{opt}}\\propto C^{0.73}`,
        COLORS.yellow,
        14,
      ),
      /* Your slider choice, for contrast with the frontier. */
      {
        id: "user-point",
        kind: "point",
        at: userAt,
        radius: 5,
        label: "you",
        style: { fill: COLORS.pink },
      },
      {
        id: "user-link",
        kind: "vector",
        from: userAt,
        to: [fx(logNOpt(logC)), fy(logDOpt(logC))],
        style: { stroke: COLORS.pink, width: 1.5, dash: [4, 4] },
      },
    );

    /* Allocation bars: of each extra decade of compute, 0.73 goes to a
       bigger model, 0.27 to more data. Bars grow with the ride. */
    const barGrow = phase(t, 4.2, 8.2);
    const bars = [
      { id: "alloc-n", y: -2.15, share: 0.73, color: COLORS.blue, text: "\\text{model } C^{0.73}" },
      { id: "alloc-d", y: -2.95, share: 0.27, color: COLORS.green, text: "\\text{data } C^{0.27}" },
    ] as const;
    nodes.push(
      texLabel("alloc-title", 0.85, -1.55, "\\text{spend extra compute on:}", COLORS.fg, 15),
    );
    for (const bar of bars) {
      const width = 4.4 * bar.share * barGrow;
      nodes.push(
        {
          id: `${bar.id}-track`,
          kind: "rect",
          layer: "static",
          at: [3.15, bar.y],
          width: 4.4,
          height: 0.42,
          style: { fill: "rgba(232,234,240,0.07)", stroke: COLORS.muted, width: 1 },
        },
        {
          id: bar.id,
          kind: "rect",
          at: [0.95 + width / 2, bar.y],
          width: Math.max(width, 0.001),
          height: 0.42,
          style: { fill: bar.color, opacity: 0.85 },
        },
        texLabel(`${bar.id}-label`, 5.55, bar.y - 0.12, bar.text, bar.color, 14),
      );
    }
    nodes.push(
      texLabel(
        "diminishing",
        0.85,
        -3.75,
        "2\\times C\\ \\Rightarrow\\ L\\times 0.966\\ \\text{(diminishing returns)}",
        COLORS.purple,
        15,
      ),
      {
        id: "caption",
        kind: "text",
        at: [0, -4.28],
        align: "center",
        text: "Kaplan et al. 2020 (arXiv:2001.08361) — loss is a power law in N, D and C; bigger models first.",
        style: { fill: COLORS.muted, fontSize: 14 },
      },
    );

    return baseScene(
      "paper-scaling",
      "Scaling laws (Kaplan et al. 2020)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      nodes,
    );
  },
});
