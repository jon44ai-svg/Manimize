import type { SceneNode } from "@manimize/ir/frame";
import { clamp01, easeInOut } from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * Mamba (Gu & Dao 2023, arXiv:2312.00752): selective state space model.
 * B, C and the timescale Delta are functions of the input token, so the
 * recurrent state h can selectively remember or forget. The scan is
 * linear-time in sequence length, vs quadratic attention.
 * The state shown is a real (toy) selective scan simulated deterministically
 * from step 0 to the current step on every frame.
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 10;
const MAX_LEN = 512;
/** Illustrative linear-cost coefficient (normalized curves, see caption). */
const LIN_COEF = 0.18;

const PARAMS = [
  {
    key: "seqLen",
    label: "Sequence length",
    min: 16,
    max: MAX_LEN,
    step: 16,
    default: 128,
    unit: "tokens",
    tex: "L",
  },
  {
    key: "stateDim",
    label: "State dimension",
    min: 4,
    max: 32,
    step: 2,
    default: 16,
    tex: "N",
  },
  {
    key: "selectivity",
    label: "Selectivity (input-dependent Δ)",
    min: 0,
    max: 1,
    step: 0.05,
    default: 0.7,
    tex: "\\Delta(x_t)",
  },
] as const;

type Align = "left" | "center" | "right";

const text = (
  id: string,
  x: number,
  y: number,
  str: string,
  color: string,
  fontSize: number,
  align: Align = "left",
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text: str,
  align,
  style: { fill: color, fontSize },
});

const texCentered = (
  id: string,
  x: number,
  y: number,
  tex: string,
  color: string,
  fontSize: number,
): SceneNode => ({
  id,
  kind: "tex",
  at: [x, y],
  tex,
  align: "center",
  style: { fill: color, fontSize },
});

const sstep = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/* ---------------- toy selective scan ---------------- */

/** Deterministic input signal u_s in [-1, 1]. */
const inputAt = (s: number): number => (Math.sin(s * 1.31) + 0.6 * Math.sin(s * 0.47 + 1.3)) / 1.6;

/** Input-dependent timescale: large Delta = update/forget, small = remember. */
const deltaAt = (s: number, sel: number): number => 0.1 + sel * 0.6 * (0.5 + 0.5 * inputAt(s));

const bAt = (i: number, s: number, sel: number): number =>
  (1 - sel) * 0.7 + sel * Math.sin(1.3 * i + 0.9 * s);

const cAt = (i: number, s: number, sel: number): number =>
  (1 - sel) * 0.7 + sel * Math.cos(1.1 * i - 0.7 * s);

interface ScanState {
  readonly hPrev: readonly number[];
  readonly hCurr: readonly number[];
  readonly delta: number;
  readonly y: number;
  readonly bMean: number;
  readonly cMean: number;
}

/** Simulate steps 0..step; h_i decays at its own timescale a_i (slow->fast). */
function simulate(n: number, sel: number, step: number): ScanState {
  let h: number[] = Array.from({ length: n }, () => 0);
  let hPrev: readonly number[] = h;
  for (let s = 0; s <= step; s++) {
    hPrev = h;
    const delta = deltaAt(s, sel);
    const u = inputAt(s);
    h = h.map((hi, i) => {
      const a = 0.25 + 1.6 * (n > 1 ? i / (n - 1) : 0);
      const decay = Math.exp(-delta * a); // discretized A-bar
      return decay * hi + (1 - decay) * bAt(i, s, sel) * u * 1.4;
    });
  }
  const meanAbs = (f: (i: number) => number): number =>
    Array.from({ length: n }, (_, i) => Math.abs(f(i))).reduce((acc, v) => acc + v, 0) / n;
  const y = (h.reduce((acc, hi, i) => acc + cAt(i, step, sel) * hi, 0) / Math.sqrt(n)) * 0.8;
  return {
    hPrev,
    hCurr: h,
    delta: deltaAt(step, sel),
    y,
    bMean: meanAbs((i) => bAt(i, step, sel)),
    cMean: meanAbs((i) => cAt(i, step, sel)),
  };
}

/* ---------------- cost plot geometry ---------------- */

const PLOT = { left: 1.15, right: 7.65, base: -1.75, height: 4.9 } as const;
const plotX = (len: number): number => PLOT.left + (len / MAX_LEN) * (PLOT.right - PLOT.left);
const quadY = (len: number): number => PLOT.base + (len / MAX_LEN) ** 2 * PLOT.height;
const linY = (len: number): number => PLOT.base + (len / MAX_LEN) * LIN_COEF * PLOT.height;

export const paperMamba = defineTemplate({
  id: "paper-mamba",
  title: "Mamba: selective state space model",
  description:
    "Mamba (Gu & Dao 2023, arXiv:2312.00752): B, C and Delta depend on the input token, " +
    "so the recurrent state h selectively remembers or forgets; linear-time scan vs " +
    "quadratic attention cost.",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => {
    const len = Math.round(num(p, "seqLen"));
    const n = Math.round(num(p, "stateDim"));
    const sel = num(p, "selectivity");
    return [
      "\\text{Mamba (Gu \\& Dao 2023, arXiv:2312.00752)}",
      "h_t = \\bar{A}_t h_{t-1} + \\bar{B}_t x_t,\\quad y_t = C_t h_t",
      `\\Delta, B, C = f(x_t),\\quad \\text{selectivity} = ${fmt(sel)}`,
      `O(L)\\ \\text{scan vs } O(L^2)\\ \\text{attention},\\quad L = ${len},\\ N = ${n}`,
    ];
  },
  build: (p, t) => {
    const seqLen = Math.round(num(p, "seqLen"));
    const n = Math.round(num(p, "stateDim"));
    const sel = num(p, "selectivity");

    /* ---- scan timing: show up to 40 steps, one token per step ---- */
    const scanSteps = Math.min(40, Math.max(16, Math.round(seqLen / 4)));
    const stepDur = DURATION / scanSteps;
    const step = Math.min(scanSteps - 1, Math.floor(t / stepDur));
    const phase = clamp01((t - step * stepDur) / stepDur);
    const shift = sstep(0.7, 1, phase);
    const scan = simulate(n, sel, step);
    const update = easeInOut(sstep(0, 0.45, phase));
    const hShown = scan.hCurr.map(
      (hi, i) => (scan.hPrev[i] ?? 0) + (hi - (scan.hPrev[i] ?? 0)) * update,
    );

    /* ---- token stream into the SSM block ---- */
    const tokenNodes: SceneNode[] = [];
    for (let i = -4; i <= 3; i++) {
      const x = -3.9 + i * 0.92 - shift * 0.92;
      const current = i === 0;
      const fade = clamp01((x + 7.95) / 0.7) * clamp01((-0.55 - x) / 0.7);
      tokenNodes.push(
        {
          id: `token-${i}`,
          kind: "rect",
          at: [x, 3.22],
          width: 0.54,
          height: 0.44,
          style: {
            fill: current ? "rgba(131,193,103,0.3)" : "rgba(232,234,240,0.07)",
            stroke: current ? COLORS.green : COLORS.muted,
            width: current ? 2 : 1,
            opacity: fade,
          },
        },
        text(
          `token-label-${i}`,
          x,
          3.22,
          `x${step + i + 5}`,
          current ? COLORS.green : COLORS.muted,
          12,
          "center",
        ),
      );
    }

    /* ---- B / C / Delta chips, modulated by the current token ---- */
    const selective = sel >= 0.05;
    const deltaNorm = clamp01((scan.delta - 0.05) / 0.65);
    const chip = (
      id: string,
      cx: number,
      width: number,
      tex: string,
      color: string,
      fill: string,
      opacity: number,
    ): SceneNode[] => [
      {
        id,
        kind: "rect",
        at: [cx, 1.98],
        width,
        height: 0.6,
        style: { fill, stroke: color, width: 1.4, opacity },
      },
      texCentered(`${id}-label`, cx, 1.98, tex, color, 16),
    ];

    /* ---- state bars h_t ---- */
    const barBase = -1.75;
    const barSlot = 6.9 / n;
    const stateNodes: SceneNode[] = hShown.flatMap((hi, i): SceneNode[] => {
      const x = -7.35 + barSlot * (i + 0.5);
      const height = Math.min(2.0, Math.max(0.03, Math.abs(hi) * 1.35));
      return [
        {
          id: `state-slot-${i}`,
          kind: "rect",
          layer: "static",
          at: [x, barBase + 1.0],
          width: barSlot * 0.68,
          height: 2.0,
          style: { fill: "rgba(232,234,240,0.04)", stroke: "rgba(232,234,240,0.12)", width: 1 },
        },
        {
          id: `state-${i}`,
          kind: "rect",
          at: [x, barBase + height / 2],
          width: barSlot * 0.68,
          height,
          style: { fill: hi >= 0 ? COLORS.green : COLORS.pink, opacity: 0.88 },
        },
      ];
    });

    /* ---- cost curves + sweeping marker at L ---- */
    const curvePts = (f: (len: number) => number): readonly (readonly [number, number])[] =>
      Array.from({ length: 65 }, (_, i) => {
        const len = (i / 64) * MAX_LEN;
        return [plotX(len), f(len)] as const;
      });
    const markerLen = 16 + (seqLen - 16) * easeInOut(clamp01(t / 8));
    const ratio = seqLen / (MAX_LEN * LIN_COEF);
    const gridNodes: SceneNode[] = [-0.5, 0.75, 2.0].map((y): SceneNode => ({
      id: `plot-grid-${y}`,
      kind: "line",
      layer: "static",
      from: [PLOT.left, y],
      to: [PLOT.right, y],
      style: { stroke: COLORS.muted, width: 1, dash: [2, 6], opacity: 0.3 },
    }));
    const tickNodes: SceneNode[] = [0, 128, 256, 384, 512].flatMap((len): SceneNode[] => [
      {
        id: `plot-tick-${len}`,
        kind: "line",
        layer: "static",
        from: [plotX(len), PLOT.base],
        to: [plotX(len), PLOT.base - 0.12],
        style: { stroke: COLORS.muted, width: 1 },
      },
      text(
        `plot-tick-label-${len}`,
        plotX(len),
        PLOT.base - 0.3,
        String(len),
        COLORS.muted,
        12,
        "center",
      ),
    ]);

    return baseScene(
      "paper-mamba",
      "Mamba: selective state spaces",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      [
        texLabel(
          "title",
          -7.8,
          4.18,
          "\\text{Mamba (Gu \\& Dao, 2023): selective state spaces}",
          COLORS.fg,
          20,
        ),
        {
          id: "arxiv",
          kind: "tex",
          at: [7.8, 4.18],
          tex: "\\text{arXiv:2312.00752}",
          align: "right",
          style: { fill: COLORS.muted, fontSize: 14 },
        },
        text("scan-label", -7.8, 3.72, "recurrent scan — one token at a time", COLORS.muted, 14),
        text("cost-label", PLOT.left, 3.72, "cost vs sequence length", COLORS.muted, 14),
        ...tokenNodes,
        {
          id: "token-arrow",
          kind: "vector",
          from: [-3.9, 2.92],
          to: [-3.9, 2.46],
          style: { stroke: COLORS.green, width: 2 },
        },
        /* SSM block */
        {
          id: "ssm-box",
          kind: "rect",
          at: [-3.9, 1.62],
          width: 6.9,
          height: 1.56,
          style: { fill: "rgba(88,196,221,0.07)", stroke: COLORS.blue, width: 1.5 },
        },
        ...chip(
          "chip-b",
          -6.05,
          1.85,
          selective ? "B(x_t)" : "B",
          COLORS.purple,
          "rgba(199,146,234,0.16)",
          0.45 + 0.55 * clamp01(scan.bMean),
        ),
        ...chip(
          "chip-c",
          -3.9,
          1.85,
          selective ? "C(x_t)" : "C",
          COLORS.pink,
          "rgba(255,126,182,0.14)",
          0.45 + 0.55 * clamp01(scan.cMean),
        ),
        ...chip(
          "chip-delta",
          -1.75,
          1.15 + 1.15 * deltaNorm,
          selective ? "\\Delta(x_t)" : "\\Delta",
          COLORS.orange,
          "rgba(255,159,67,0.18)",
          0.55 + 0.45 * deltaNorm,
        ),
        texCentered(
          "ssm-eq",
          -3.9,
          1.12,
          "h_t = \\bar{A}_t h_{t-1} + \\bar{B}_t x_t,\\quad y_t = C_t h_t",
          COLORS.fg,
          15,
        ),
        /* state */
        texLabel("state-label", -7.8, 0.52, `\\text{state } h_t,\\ N = ${n}`, COLORS.fg, 15),
        {
          id: "delta-value",
          kind: "tex",
          at: [-0.45, 0.52],
          tex: `\\Delta_t = ${fmt(scan.delta)}`,
          align: "right",
          style: { fill: COLORS.orange, fontSize: 15 },
        },
        ...stateNodes,
        {
          id: "state-baseline",
          kind: "line",
          layer: "static",
          from: [-7.45, barBase],
          to: [-0.35, barBase],
          style: { stroke: COLORS.muted, width: 1.5 },
        },
        text("state-slow", -7.35, barBase - 0.28, "slow dims", COLORS.muted, 11),
        text("state-fast", -0.45, barBase - 0.28, "fast dims", COLORS.muted, 11, "right"),
        /* output + captions */
        {
          id: "output-dot",
          kind: "circle",
          center: [-6.95, -2.42],
          radius: 0.13 + 0.1 * Math.min(1, Math.abs(scan.y)),
          style: { fill: COLORS.yellow, stroke: COLORS.yellow },
        },
        texLabel("output-value", -6.6, -2.42, `y_t = ${fmt(scan.y)}`, COLORS.yellow, 16),
        {
          id: "step-value",
          kind: "tex",
          at: [-0.45, -2.42],
          tex: `\\text{step } ${step + 1}/${scanSteps}`,
          align: "right",
          style: { fill: COLORS.muted, fontSize: 14 },
        },
        texLabel(
          "selectivity-caption",
          -7.8,
          -3.0,
          selective
            ? "\\Delta, B, C \\text{ depend on } x_t\\text{: content-based memory}"
            : "\\text{LTI SSM: } \\Delta, B, C \\text{ constant (S4-like)}",
          COLORS.orange,
          14.5,
        ),
        texLabel(
          "complexity-caption",
          -7.8,
          -3.5,
          "\\text{fixed-size state} \\Rightarrow O(L)\\ \\text{time, } O(1)\\ \\text{memory/step}",
          COLORS.fg,
          14.5,
        ),
        texLabel(
          "scan-caption",
          -7.8,
          -4.0,
          "\\text{train: parallel scan; \\quad infer: recurrence}",
          COLORS.muted,
          13.5,
        ),
        /* cost plot */
        ...gridNodes,
        {
          id: "plot-y-axis",
          kind: "line",
          layer: "static",
          from: [PLOT.left, PLOT.base],
          to: [PLOT.left, 3.35],
          style: { stroke: COLORS.muted, width: 1.5 },
        },
        {
          id: "plot-x-axis",
          kind: "line",
          layer: "static",
          from: [PLOT.left, PLOT.base],
          to: [PLOT.right, PLOT.base],
          style: { stroke: COLORS.muted, width: 1.5 },
        },
        text("plot-cost-label", PLOT.left + 0.15, 3.12, "cost", COLORS.muted, 12),
        {
          id: "curve-attention",
          kind: "plot",
          layer: "static",
          points: curvePts(quadY),
          style: { stroke: COLORS.red, width: 3 },
        },
        {
          id: "curve-mamba",
          kind: "plot",
          layer: "static",
          points: curvePts(linY),
          style: { stroke: COLORS.green, width: 3 },
        },
        texLabel("curve-attention-label", 5.35, 2.92, "O(L^2)\\ \\text{attention}", COLORS.red, 15),
        texLabel("curve-mamba-label", 5.45, -0.5, "O(L)\\ \\text{Mamba scan}", COLORS.green, 15),
        {
          id: "marker-line",
          kind: "line",
          from: [plotX(markerLen), PLOT.base],
          to: [plotX(markerLen), quadY(markerLen)],
          style: { stroke: COLORS.yellow, width: 1.5, dash: [4, 4], opacity: 0.8 },
        },
        {
          id: "marker-attention",
          kind: "point",
          at: [plotX(markerLen), quadY(markerLen)],
          radius: 5,
          style: { fill: COLORS.red },
        },
        {
          id: "marker-mamba",
          kind: "point",
          at: [plotX(markerLen), linY(markerLen)],
          radius: 5,
          style: { fill: COLORS.green },
        },
        text(
          "marker-label",
          plotX(markerLen),
          quadY(markerLen) + 0.3,
          `L=${Math.round(markerLen)}`,
          COLORS.yellow,
          13,
          "center",
        ),
        ...tickNodes,
        texCentered(
          "plot-x-label",
          4.4,
          PLOT.base - 0.68,
          "L\\ \\text{(tokens)}",
          COLORS.muted,
          14,
        ),
        texLabel(
          "ratio-caption",
          PLOT.left,
          -3.15,
          `\\text{at } L = ${seqLen}\\text{: attention} \\approx ${fmt(ratio, 1)}\\times\\ \\text{scan cost}`,
          COLORS.fg,
          14.5,
        ),
        texLabel(
          "ratio-note",
          PLOT.left,
          -3.65,
          "\\text{schematic normalized curves; gap grows } \\propto L",
          COLORS.muted,
          13.5,
        ),
      ],
    );
  },
});
