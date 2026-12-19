/* oxlint-disable max-lines -- ten concept templates in one owned file, like the exempt
   paper-*.ts templates; integrator may prefer an .oxlintrc.json override instead. */
import type { SceneNode } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num, type Template } from "../types.js";

/** One paper concept + its original, deterministic visualization template. */
export interface ConceptViz {
  readonly id: string;
  readonly paperId: string;
  readonly arxiv: string;
  readonly title: string;
  readonly concept: string;
  readonly explanation: string;
  readonly citation: string;
  readonly template: Template;
}
const B = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DUR = 8;
type Draw = (v: number, u: number) => SceneNode[];
interface Spec {
  slug: string;
  title: string;
  concept: string;
  explanation: string;
  citation: string;
  param: readonly [string, string, number, number, number, number, string];
  tex: (v: number) => string;
  draw: Draw;
}
const cl = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const val = (i: number, j: number, s = 1): number => Math.sin(i * 12.99 + j * 78.23 + s * 37.7);
const R = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  c: string,
  o = 1,
): SceneNode => ({
  id,
  kind: "rect",
  at: [x, y],
  width: w,
  height: Math.max(0.02, h),
  style: { fill: c, opacity: cl(o) },
});
const X = (
  id: string,
  x: number,
  y: number,
  tex: string,
  c: string = COLORS.fg,
  s = 17,
): SceneNode => ({
  id,
  kind: "tex",
  at: [x, y],
  tex,
  align: "center",
  style: { fill: c, fontSize: s },
});
const W = (
  id: string,
  x: number,
  y: number,
  text: string,
  c: string = COLORS.fg,
  s = 15,
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text,
  align: "center",
  style: { fill: c, fontSize: s },
});
const L = (id: string, x1: number, y1: number, x2: number, y2: number, c: string): SceneNode => ({
  id,
  kind: "line",
  from: [x1, y1],
  to: [x2, y2],
  style: { stroke: c, width: 2 },
});
const V = (id: string, x1: number, y1: number, x2: number, y2: number, c: string): SceneNode => ({
  id,
  kind: "vector",
  from: [x1, y1],
  to: [x2, y2],
  style: { stroke: c, width: 2.5 },
});
const O = (id: string, x: number, y: number, r: number, c: string, o = 0.9): SceneNode => ({
  id,
  kind: "circle",
  center: [x, y],
  radius: r,
  style: { fill: c, opacity: cl(o) },
});
const grid = (
  id: string,
  cx: number,
  cy: number,
  cols: number,
  rows: number,
  cell: number,
  c: string,
  op: (i: number, j: number) => number,
): SceneNode[] =>
  Array.from({ length: cols * rows }, (_, k) => {
    const i = Math.floor(k / cols),
      j = k % cols;
    return R(
      `${id}-${i}-${j}`,
      cx + (j - (cols - 1) / 2) * cell,
      cy + ((rows - 1) / 2 - i) * cell,
      cell * 0.9,
      cell * 0.9,
      c,
      op(i, j),
    );
  });
const bars = (
  id: string,
  vs: readonly number[],
  x0: number,
  y0: number,
  w: number,
  gap: number,
  c: string,
  hot = -1,
): SceneNode[] =>
  vs.map((v, i) =>
    R(
      `${id}-${i}`,
      x0 + i * (w + gap),
      y0 + v / 2,
      w,
      Math.abs(v),
      i === hot ? COLORS.yellow : c,
      0.9,
    ),
  );
const curve = (
  id: string,
  f: (x: number) => number,
  x0: number,
  x1: number,
  y0: number,
  sy: number,
  c: string,
): SceneNode => ({
  id,
  kind: "plot",
  style: { stroke: c, width: 3 },
  points: Array.from({ length: 41 }, (_, i) => {
    const x = i / 40;
    return [x0 + x * (x1 - x0), y0 + f(x) * sy] as const;
  }),
});
function make(s: Spec): ConceptViz {
  const id = `concept-lora-${s.slug}`;
  const [key, label, min, max, step, def, ptex] = s.param;
  const params = [{ key, label, min, max, step, default: def, tex: ptex }];
  const template = defineTemplate({
    id,
    title: s.title,
    description: s.explanation,
    params,
    duration: DUR,
    texLabels: (p) => [s.tex(num(p, key)), `\\text{LoRA ${s.citation}}`],
    build: (p, t) => {
      const v = num(p, key);
      return baseScene(id, s.title, B, DUR, true, params, [
        texLabel("title", -7.8, 4.15, `\\text{${s.title}}`, COLORS.yellow, 21),
        texLabel("cite", 4.6, 4.15, `\\text{arXiv:2106.09685 ${s.citation}}`, COLORS.muted, 13),
        ...s.draw(v, t / DUR),
        X("foot", 0, -4.05, s.tex(v), COLORS.fg, 16),
      ]);
    },
  });
  return {
    id,
    paperId: "lora",
    arxiv: "2106.09685",
    title: s.title,
    concept: s.concept,
    explanation: s.explanation,
    citation: s.citation,
    template,
  };
}
export const loraConcepts: readonly ConceptViz[] = [
  make({
    slug: "intrinsic-rank",
    title: "Intrinsic rank of adaptation",
    concept: "Low intrinsic rank",
    explanation:
      "Weight changes during adaptation may live in a far lower-dimensional subspace than the full weight space.",
    citation: "§1, p. 2; §4.1, p. 4",
    param: ["rank", "Rank r", 1, 64, 1, 4, "r"],
    tex: (r) => `r=${fmt(r, 0)} \\ll d=12288\\quad \\text{(GPT-3 scale in paper)}`,
    draw: (r, u) => [
      L("ax", -6.5, -2.6, 1.5, -2.6, COLORS.muted),
      L("ay", -6.5, -2.6, -6.5, 2.6, COLORS.muted),
      L("sub", -6.5, -2.2, 1.2, 1.9, COLORS.green),
      ...Array.from({ length: 36 }, (_, i) => {
        const x = -6 + (i % 9) * 0.8,
          y = -1.8 + Math.floor(i / 9) * 1.1 + val(i, 3) * 0.3;
        const py = -2.2 + (x + 6.5) * 0.53,
          k = u * (1 - Math.min(0.75, r / 80));
        return O(`pt-${i}`, x, y + (py - y) * k, 0.11, COLORS.blue, 0.85);
      }),
      ...bars(
        "res",
        Array.from({ length: 8 }, (_, i) => 2.6 * Math.exp(-i * (0.25 + r / 18)) * (1 - u * 0.4)),
        2.6,
        -2.6,
        0.42,
        0.16,
        COLORS.orange,
      ),
      X("rl", 4.8, 2.7, "\\text{residual by direction}", COLORS.orange, 15),
      X("sl", -2.6, 2.9, "\\text{update cloud} \\to \\text{low-rank subspace}", COLORS.green, 16),
    ],
  }),
  make({
    slug: "low-rank-update",
    title: "Frozen W0 plus BA update",
    concept: "Low-rank update ΔW = BA",
    explanation:
      "Freeze pretrained W0 and train only B (d×r) and A (r×k), so the update ΔW=BA has rank at most r.",
    citation: "§4.1, p. 4, Eq. (3)",
    param: ["dim", "Matrix size d", 256, 4096, 256, 1024, "d"],
    tex: (d) =>
      `h=W_0x+BAx,\\quad 2dr=${fmt((2 * d * 8) / 1000, 1)}k \\text{ vs } d^2=${fmt((d * d) / 1e6, 1)}M\\ (r=8)`,
    draw: (d, u) => [
      ...grid(
        "w0",
        -5.6,
        0.4,
        7,
        7,
        0.42,
        COLORS.muted,
        (i, j) => 0.25 + 0.55 * Math.abs(val(i, j)),
      ),
      ...grid(
        "bm",
        -2.7,
        0.4,
        2,
        7,
        0.42,
        COLORS.blue,
        (i, j) => 0.3 + 0.65 * u * Math.abs(val(i, j, 2)),
      ),
      ...grid(
        "am",
        -0.9,
        0.4,
        7,
        2,
        0.42,
        COLORS.green,
        (i, j) => 0.3 + 0.65 * u * Math.abs(val(i, j, 3)),
      ),
      ...grid(
        "dw",
        2.9,
        0.4,
        7,
        7,
        0.42,
        COLORS.purple,
        (i, j) => 0.15 + 0.8 * u * Math.abs(val(i, j, 4)),
      ),
      X("lw", -5.6, 2.4, "W_0\\ \\text{frozen}", COLORS.muted),
      X("lb", -2.7, 2.4, "B", COLORS.blue),
      X("la", -0.9, 2.4, "A", COLORS.green),
      X("ld", 2.9, 2.4, "\\Delta W=BA", COLORS.purple),
      W("plus", -3.9, 0.4, "+", COLORS.fg, 26),
      W("eq", 1.05, 0.4, "=", COLORS.fg, 26),
      X("cnt", 5.9, 0.4, `\\frac{2dr}{d^2}=${fmt(1600 / d, 2)}\\%`, COLORS.yellow, 18),
    ],
  }),
  make({
    slug: "alpha-scaling-init",
    title: "Zero-start init and α/r scaling",
    concept: "Initialization and α/r scaling",
    explanation:
      "A starts random Gaussian and B starts at zero so ΔW=0 initially; ΔW x is scaled by α/r to ease retuning across r.",
    citation: "§4.1, p. 4",
    param: ["alpha", "Alpha α", 1, 64, 1, 16, "\\alpha"],
    tex: (a) => `\\Delta W_0=0,\\quad \\text{scale}=\\alpha/r=${fmt(a / 8)}\\ (r=8)`,
    draw: (a, u) => [
      ...bars(
        "ga",
        Array.from({ length: 12 }, (_, i) => 0.4 + 1.7 * Math.abs(val(i, 5))),
        -7,
        -2.4,
        0.34,
        0.13,
        COLORS.green,
      ),
      ...bars(
        "gb",
        Array.from({ length: 12 }, (_, i) => u * (0.3 + 1.6 * Math.abs(val(i, 6)))),
        -1.6,
        -2.4,
        0.34,
        0.13,
        COLORS.blue,
      ),
      curve(
        "grow",
        (x) => (1 - Math.exp(-3 * x)) * Math.min(1.6, a / 16),
        3.6,
        7.3,
        -2.4,
        2.2,
        COLORS.purple,
      ),
      L("base", -7.3, -2.4, 7.5, -2.4, COLORS.muted),
      X("la", -4.4, 2.6, "A\\sim\\mathcal{N}(0,\\sigma^2)", COLORS.green),
      X("lb", 1, 2.6, "B=0\\ \\text{at start}", COLORS.blue),
      X("lc", 5.5, 2.6, "\\|\\Delta W\\|\\ \\text{grows}", COLORS.purple),
      O(
        "now",
        3.6 + u * 3.7,
        -2.4 + (1 - Math.exp(-3 * u)) * Math.min(1.6, a / 16) * 2.2,
        0.14,
        COLORS.yellow,
      ),
    ],
  }),
  make({
    slug: "merge-no-latency",
    title: "Merging removes inference latency",
    concept: "Merge into W, no added latency",
    explanation:
      "At deployment W=W0+BA is stored as one matrix, unlike adapter layers that add sequential compute and latency.",
    citation: "§3–§4.1, pp. 3–5, Table 1 p. 4",
    param: ["batch", "Batch size", 1, 32, 1, 1, "b"],
    tex: (b) => `W=W_0+BA\\quad \\text{batch }${fmt(b, 0)}: \\text{ merged latency = fine-tuned}`,
    draw: (b, u) => {
      const rows: readonly (readonly [number, number, number])[] = [
        [1, 19.8, 25.8],
        [16, 338, 366.3],
        [32, 1449.4, 1492.2],
      ];
      const near = rows.reduce(
        (best, r) => (Math.abs(r[0] - b) < Math.abs(best[0] - b) ? r : best),
        rows[0] ?? [1, 1, 1],
      );
      const over = (near[2] / near[1] - 1) * 100;
      return [
        R("blk1", -5.4, 1.5, 2.6, 0.8, COLORS.muted, 0.7),
        R("adp", -5.4, 0.4, 2.6, 0.55, COLORS.red, 0.9),
        R("blk2", -5.4, -0.7, 2.6, 0.8, COLORS.muted, 0.7),
        W("al", -5.4, 0.4, "adapter (sequential)", COLORS.fg, 14),
        V("arr", -3.7, 0.4, -2.2, 0.4, COLORS.yellow),
        R("merged", -0.4, 0.4, 2.8, 1.7, COLORS.green, 0.35 + 0.55 * u),
        X("ml", -0.4, 0.4, "W_0+BA", COLORS.green, 19),
        ...bars("lat", [2.6, 2.6 * (1 + over / 100)], 2.6, -2.4, 1.1, 0.7, COLORS.blue, 1),
        W("l1", 3.15, -2.85, "merged/FT", COLORS.fg, 14),
        W("l2", 4.95, -2.85, "AdapterH", COLORS.fg, 14),
        X(
          "ov",
          4.1,
          2.2,
          `+${fmt(over, 1)}\\%\\ \\text{(Table 1, batch ${near[0]})}`,
          COLORS.red,
          16,
        ),
      ];
    },
  }),
  make({
    slug: "task-switching",
    title: "One base, many swappable LoRAs",
    concept: "Shared base, task switching",
    explanation:
      "Share one frozen pretrained model and swap only small A/B modules per task, cutting storage and switching cost.",
    citation: "§1, p. 2; §4.2, p. 5",
    param: ["tasks", "Tasks", 1, 100, 1, 20, "n"],
    tex: (n) =>
      `${fmt(n, 0)}\\ \\text{tasks: } 350+0.035\\times${fmt(n, 0)}=${fmt(350 + 0.035 * n, 1)}\\text{GB vs }${fmt(350 * n, 0)}\\text{GB}`,
    draw: (n, u) => {
      const shown = Math.min(24, Math.round(n)),
        hot = Math.min(shown - 1, Math.floor(u * shown));
      return [
        R("base", -5.6, 0.2, 3.2, 3.4, COLORS.muted, 0.45),
        X("bl", -5.6, 0.2, "W_0\\ \\text{shared}", COLORS.fg, 18),
        ...Array.from({ length: shown }, (_, i) =>
          R(
            `chip-${i}`,
            -2.6 + (i % 6) * 0.95,
            1.9 - Math.floor(i / 6) * 0.95,
            0.78,
            0.72,
            i === hot ? COLORS.yellow : COLORS.blue,
            i === hot ? 1 : 0.55,
          ),
        ),
        W("cl", 0, 2.85, "A/B per task — swap the chip", COLORS.blue, 15),
        ...bars(
          "store",
          [3.4, 0.35 + (3 * Math.log10(1 + n)) / 2],
          4.2,
          -2.5,
          0.95,
          0.6,
          COLORS.orange,
          1,
        ),
        W("s1", 4.65, -2.9, "full copies", COLORS.fg, 13),
        W("s2", 6.2, -2.9, "LoRA (log)", COLORS.fg, 13),
      ];
    },
  }),
  make({
    slug: "optimizer-vram",
    title: "No optimizer state for frozen weights",
    concept: "Training memory savings",
    explanation:
      "Frozen weights need no gradients or Adam states, cutting GPT-3 training VRAM from 1.2TB to 350GB in the paper.",
    citation: "§4.2, p. 5",
    param: ["rank", "Rank r", 1, 64, 1, 4, "r"],
    tex: (r) =>
      `r=${fmt(r, 0)}:\\ \\text{trainable}\\approx${fmt((100 * 2 * r) / 12288, 2)}\\%\\ \\text{of a }d{=}12288\\ \\text{matrix}`,
    draw: (r, u) => {
      const frac = Math.min(0.45, 0.04 + r / 160);
      return [
        R("ft-w", -4.6, -1.1, 1.7, 2.6, COLORS.muted, 0.8),
        R("ft-g", -4.6, 0.75, 1.7, 1.1, COLORS.red, 0.85),
        R("ft-o", -4.6, 1.95, 1.7, 1.3, COLORS.orange, 0.85),
        W("ft", -4.6, -2.85, "full FT: 1.2TB", COLORS.fg, 15),
        R("lo-w", 0.2, -1.55, 1.7, 1.7, COLORS.muted, 0.8),
        R("lo-ab", 0.2, -0.55 + frac * u, 1.7, 0.25 + frac * 1.6, COLORS.green, 0.95),
        W("lo", 0.2, -2.85, "LoRA: 350GB", COLORS.green, 15),
        X("leg", 4.6, 1.8, "\\text{weights / grads / Adam}", COLORS.fg, 15),
        X("note", 4.6, 0.7, "\\text{frozen: no grad, no Adam}", COLORS.green, 15),
        X("spd", 4.6, -0.5, "\\text{25\\% faster training (GPT-3)}", COLORS.yellow, 15),
        L("base", -6, -2.4, 6.8, -2.4, COLORS.muted),
      ];
    },
  }),
  make({
    slug: "which-matrices",
    title: "Adapt Wq and Wv, not one matrix deeply",
    concept: "Which matrices to adapt",
    explanation:
      "At a fixed 18M-parameter budget, spreading LoRA over Wq and Wv beats putting all rank into a single matrix type.",
    citation: "§7.1, p. 10, Table 5",
    param: ["types", "Matrix types adapted", 1, 4, 1, 2, "m"],
    tex: (m) =>
      `\\text{18M budget, types}=${fmt(m, 0)}:\\ W_qW_v\\ 73.7\\ \\text{WikiSQL (Table 5)}`,
    draw: (m, u) => {
      const labels = ["Wq", "Wk", "Wv", "Wo", "WqWk", "WqWv", "all4"];
      const scores = [70.4, 70.0, 73.0, 73.2, 71.4, 73.7, 73.7];
      const hot = m <= 1 ? 3 : m === 2 ? 5 : 6;
      return [
        ...bars(
          "sc",
          scores.map((s) => (s - 68) * 0.62 * (0.35 + 0.65 * u)),
          -6.6,
          -2.5,
          0.85,
          0.55,
          COLORS.blue,
          hot,
        ),
        ...labels.map((s, i) =>
          W(`lab-${i}`, -6.6 + i * 1.4, -2.95, s, i === hot ? COLORS.yellow : COLORS.fg, 14),
        ),
        ...scores.map((s, i) =>
          W(`val-${i}`, -6.6 + i * 1.4, -2.25 + (s - 68) * 0.62, fmt(s, 1), COLORS.fg, 13),
        ),
        X("cap", 0, 2.8, "\\text{WikiSQL accuracy, same 18M trainable params}", COLORS.fg, 16),
        L("base", -7.4, -2.5, 3.2, -2.5, COLORS.muted),
      ];
    },
  }),
  make({
    slug: "rank-saturation",
    title: "Rank one can already suffice",
    concept: "Optimal rank saturates early",
    explanation:
      "For Wq+Wv on WikiSQL/MultiNLI, accuracy is nearly flat from r=1 to r=64 while trainable parameters keep growing.",
    citation: "§7.2, p. 10, Table 6",
    param: ["logr", "log2 rank", 0, 6, 1, 2, "\\log_2 r"],
    tex: (l) =>
      `r=${fmt(Math.min(64, 2 ** l), 0)}:\\ W_qW_v\\ \\text{WikiSQL}\\approx73.4\\text{–}73.8\\ (r=1\\text{–}64)`,
    draw: (l, u) => {
      const acc = [73.4, 73.3, 73.7, 73.8, 73.5],
        xs = [0, 1, 2, 3, 6];
      return [
        L("ax", -6.8, -2.5, 5.8, -2.5, COLORS.muted),
        L("ay", -6.8, -2.5, -6.8, 2.7, COLORS.muted),
        curve("params", (x) => x * x * 4.4 * u, -6.8, 5.8, -2.5, 1, COLORS.orange),
        {
          id: "acc",
          kind: "plot",
          style: { stroke: COLORS.green, width: 3 },
          points: acc.map((s, i) => [-6.8 + (xs[i] ?? 0) * 2.1, -2.5 + (s - 72.8) * 2.2] as const),
        },
        ...acc.map((s, i) =>
          O(`acc-${i}`, -6.8 + (xs[i] ?? 0) * 2.1, -2.5 + (s - 72.8) * 2.2, 0.13, COLORS.green),
        ),
        O("now", -6.8 + l * 2.1, -0.4, 0.17, COLORS.yellow),
        X("la", 1.5, 2.7, "\\text{accuracy: flat}", COLORS.green, 16),
        X("lp", 3.4, -1.2, "\\text{params }\\propto r", COLORS.orange, 16),
        W(
          "xl",
          -0.5,
          -3.05,
          "r = 1        2        4        8                    64",
          COLORS.muted,
          13,
        ),
      ];
    },
  }),
  make({
    slug: "subspace-overlap",
    title: "Top singular directions agree across r",
    concept: "Subspace similarity across ranks",
    explanation:
      "Normalized subspace similarity φ shows the top direction of r=8 and r=64 updates overlaps strongly; extra directions look like noise.",
    citation: "§7.2, p. 11, Fig. 3, Eq. (4)",
    param: ["topi", "Top directions i", 1, 8, 1, 1, "i"],
    tex: (i) =>
      `\\varphi=\\|U_{A,i}^{r=8\\top}U_{A,j}^{r=64}\\|_F^2/\\min(i,j),\\quad i=${fmt(i, 0)}`,
    draw: (i, u) => [
      ...grid("phi", -2.2, 0.1, 8, 8, 0.56, COLORS.purple, (a, b) =>
        cl(
          (a === 0 && b === 0
            ? 0.95
            : Math.exp(-(a + b) * 0.85) * (0.5 + 0.5 * Math.abs(val(a, b, 7)))) *
            (0.4 + 0.6 * u),
        ),
      ),
      R("row", -2.2, 0.1 + (3.5 - (i - 1)) * 0.56, 4.7, 0.6, COLORS.yellow, 0.28),
      X("cap", -2.2, 2.95, "\\varphi(i,j): r=8\\ \\text{vs}\\ r=64", COLORS.purple, 16),
      W("xl", -2.2, -2.55, "j = top directions of r=64 →", COLORS.muted, 13),
      X("note", 4.3, 1.2, "\\text{top direction: }\\varphi>0.5", COLORS.green, 15),
      X("note2", 4.3, 0.2, "\\text{rest: mostly noise}", COLORS.orange, 15),
      X("note3", 4.3, -0.9, "\\Rightarrow r=1\\ \\text{can work}", COLORS.yellow, 16),
    ],
  }),
  make({
    slug: "amplification",
    title: "ΔW amplifies neglected directions",
    concept: "Amplification of non-top directions",
    explanation:
      "ΔW correlates with W more than random directions but amplifies directions W barely uses — about 21.5× at r=4 for ΔWq.",
    citation: "§7.3, p. 12, Table 7",
    param: ["rank", "Rank r", 4, 64, 4, 4, "r"],
    tex: (r) =>
      `r=${fmt(r, 0)}:\\ \\|U^\\top W_qV^\\top\\|_F\\ \\text{for }\\Delta W_q\\text{ dirs vs random (Table 7)}`,
    draw: (r, u) => {
      const k = (Math.log2(r) - 2) / 4,
        lerp = (a: number, b: number): number => a + (b - a) * k;
      const vs = [lerp(0.32, 1.9), lerp(0.02, 0.33), lerp(21.67, 37.71)];
      const hs = vs.map((v) => (Math.log10(v) + 2) * 1.35 * (0.4 + 0.6 * u));
      return [
        ...bars("fro", hs, -5.6, -2.5, 1.25, 1.15, COLORS.blue, 0),
        W("l0", -5.6, -2.95, "ΔW dirs", COLORS.yellow, 14),
        W("l1", -3.2, -2.95, "random", COLORS.fg, 14),
        W("l2", -0.8, -2.95, "W top dirs", COLORS.fg, 14),
        ...vs.map((v, i) =>
          W(`v-${i}`, -5.6 + i * 2.4, -2.2 + (hs[i] ?? 0), fmt(v), COLORS.fg, 14),
        ),
        L("base", -6.6, -2.5, 1.2, -2.5, COLORS.muted),
        X("amp", 4.3, 1.5, "\\|\\Delta W_q\\|_F/0.32\\approx21.5\\ (r=4)", COLORS.green, 15),
        X("cap", 4.3, 0.4, "\\text{log scale; values from Table 7}", COLORS.muted, 14),
        V("arr", 2.6, -1.4, 4.6, 0.9, COLORS.yellow),
      ];
    },
  }),
];
