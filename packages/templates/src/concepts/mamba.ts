/* oxlint-disable max-lines -- ten concept templates in one owned file, like the exempt
   paper-*.ts templates; integrator may prefer an .oxlintrc.json override instead. */
import type { SceneNode } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";
import type { ConceptViz } from "./lora.js";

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
const tokens = (
  id: string,
  labels: readonly string[],
  x0: number,
  y: number,
  w: number,
  hot: (i: number) => boolean,
  c: string,
): SceneNode[] =>
  labels.flatMap((s, i) => [
    R(
      `${id}-${i}`,
      x0 + i * (w + 0.14),
      y,
      w,
      0.62,
      hot(i) ? c : COLORS.muted,
      hot(i) ? 0.95 : 0.3,
    ),
    W(`${id}t-${i}`, x0 + i * (w + 0.14), y, s, COLORS.fg, 14),
  ]);
function make(s: Spec): ConceptViz {
  const id = `concept-mamba-${s.slug}`;
  const [key, label, min, max, step, def, ptex] = s.param;
  const params = [{ key, label, min, max, step, default: def, tex: ptex }];
  const template = defineTemplate({
    id,
    title: s.title,
    description: s.explanation,
    params,
    duration: DUR,
    texLabels: (p) => [s.tex(num(p, key)), `\\text{Mamba ${s.citation}}`],
    build: (p, t) => {
      const v = num(p, key);
      return baseScene(id, s.title, B, DUR, true, params, [
        texLabel("title", -7.8, 4.15, `\\text{${s.title}}`, COLORS.yellow, 21),
        texLabel("cite", 4.6, 4.15, `\\text{arXiv:2312.00752 ${s.citation}}`, COLORS.muted, 13),
        ...s.draw(v, t / DUR),
        X("foot", 0, -4.05, s.tex(v), COLORS.fg, 16),
      ]);
    },
  });
  return {
    id,
    paperId: "mamba",
    arxiv: "2312.00752",
    title: s.title,
    concept: s.concept,
    explanation: s.explanation,
    citation: s.citation,
    template,
  };
}
export const mambaConcepts: readonly ConceptViz[] = [
  make({
    slug: "continuous-ssm",
    title: "Continuous state space system",
    concept: "Continuous-time SSM",
    explanation:
      "An SSM maps input x(t) to output y(t) through a latent state h(t) obeying h'=Ah+Bx, y=Ch.",
    citation: "§2, p. 3, Eq. (1)",
    param: ["state", "State dim N", 2, 32, 1, 16, "N"],
    tex: (n) => `h'(t)=Ah(t)+Bx(t),\\quad y(t)=Ch(t),\\quad N=${fmt(n, 0)}`,
    draw: (n, u) => [
      curve(
        "xin",
        (x) => Math.sin(x * 9) * 0.7 + Math.sin(x * 23) * 0.3,
        -7.4,
        -3.4,
        0.3,
        1.5,
        COLORS.blue,
      ),
      X("lx", -5.4, 2.7, "x(t)", COLORS.blue, 19),
      V("a1", -3.2, 0.3, -2.2, 0.3, COLORS.yellow),
      ...bars(
        "h",
        Array.from(
          { length: 10 },
          (_, i) =>
            (0.3 + 1.9 * Math.abs(Math.sin(i * 1.3 + u * 6))) * Math.min(1.15, 0.45 + n / 28),
        ),
        -1.7,
        -1.9,
        0.3,
        0.12,
        COLORS.green,
      ),
      X("lh", 0.1, 2.7, "h(t)\\in\\mathbb{R}^N", COLORS.green, 17),
      V("a2", 2.3, 0.3, 3.3, 0.3, COLORS.yellow),
      curve("yout", (x) => Math.sin(x * 9 - 0.7) * 0.65, 3.6, 7.4, 0.3, 1.5, COLORS.purple),
      X("ly", 5.5, 2.7, "y(t)", COLORS.purple, 19),
      X(
        "eq",
        0,
        -2.9,
        "\\text{state }h\\text{ compresses the past into }N\\text{ numbers/channel}",
        COLORS.muted,
        15,
      ),
    ],
  }),
  make({
    slug: "discretization-zoh",
    title: "Discretization: Δ sets the step",
    concept: "Zero-order-hold discretization",
    explanation:
      "A step size Δ turns continuous (A,B) into discrete (Ā,B̄) via Ā=exp(ΔA), controlling memory decay per token.",
    citation: "§2, p. 3, Eq. (4)",
    param: ["delta", "Step Δ", 0.01, 1, 0.01, 0.2, "\\Delta"],
    tex: (d) =>
      `\\bar A=e^{\\Delta A},\\quad \\Delta=${fmt(d)}\\Rightarrow \\bar A=${fmt(Math.exp(-d))}\\ (A=-1)`,
    draw: (d, u) => {
      const steps = Math.max(3, Math.round(16 * (1 - d) + 3));
      return [
        curve("cont", (x) => Math.exp(-2.2 * x) * Math.cos(x * 7), -7.2, 0.6, 0.2, 2, COLORS.muted),
        ...Array.from({ length: steps }, (_, i) => {
          const x = i / (steps - 1);
          return O(
            `smp-${i}`,
            -7.2 + x * 7.8,
            0.2 + Math.exp(-2.2 * x) * Math.cos(x * 7) * 2,
            0.13,
            i / steps <= u ? COLORS.yellow : COLORS.blue,
          );
        }),
        X("lc", -3.3, 3, "\\text{continuous }\\to\\text{ samples every }\\Delta", COLORS.fg, 16),
        ...bars(
          "decay",
          Array.from({ length: 9 }, (_, i) => 3.4 * Math.exp(-d * i * 1.4)),
          2.2,
          -2.5,
          0.42,
          0.16,
          COLORS.green,
        ),
        X("ld", 4.6, 2.9, "\\bar A^k\\ \\text{memory decay}", COLORS.green, 16),
        L("base", -7.4, -2.5, 7.4, -2.5, COLORS.muted),
      ];
    },
  }),
  make({
    slug: "recurrence-vs-convolution",
    title: "One SSM, recurrence or convolution",
    concept: "Recurrence ⇔ convolution (LTI)",
    explanation:
      "Time-invariant SSMs compute either as a step-by-step recurrence or as one global convolution with kernel K.",
    citation: "§2, p. 3, Eqs. (2)–(3)",
    param: ["len", "Sequence length L", 4, 64, 1, 16, "L"],
    tex: (l) =>
      `h_t=\\bar Ah_{t-1}+\\bar Bx_t\\ \\Longleftrightarrow\\ y=x*\\bar K,\\quad L=${fmt(l, 0)}`,
    draw: (l, u) => {
      const n = Math.min(10, Math.round(l / 2)),
        hot = Math.min(n - 1, Math.floor(u * n));
      return [
        ...Array.from({ length: n }, (_, i) =>
          O(`h-${i}`, -6.6 + i * 1.45, 1.7, 0.34, i === hot ? COLORS.yellow : COLORS.green, 0.9),
        ),
        ...Array.from({ length: n - 1 }, (_, i) =>
          V(`e-${i}`, -6.25 + i * 1.45, 1.7, -5.55 + i * 1.45, 1.7, COLORS.muted),
        ),
        ...Array.from({ length: n }, (_, i) =>
          W(`ht-${i}`, -6.6 + i * 1.45, 1.7, `h${i}`, COLORS.fg, 12),
        ),
        X("lr", -3, 3, "\\text{recurrence: train/infer step by step}", COLORS.green, 15),
        ...bars(
          "kern",
          Array.from(
            { length: 14 },
            (_, i) => 2.4 * Math.exp(-i * 0.32) * (0.6 + 0.4 * Math.cos(i)),
          ),
          -6.6,
          -2.6,
          0.62,
          0.3,
          COLORS.purple,
        ),
        X(
          "lk",
          -0.5,
          0.15,
          "\\bar K=(C\\bar B,\\ C\\bar A\\bar B,\\ \\dots,\\ C\\bar A^{L-1}\\bar B)\\quad y=x*\\bar K",
          COLORS.purple,
          16,
        ),
        X("note", 4.9, -2.2, "\\text{same }y", COLORS.yellow, 16),
      ];
    },
  }),
  make({
    slug: "diagonal-state",
    title: "Diagonal A, D×N expanded state",
    concept: "Structured (diagonal) A",
    explanation:
      "With diagonal A each channel keeps an N-dim state, so the full hidden state is D×N — the efficiency bottleneck.",
    citation: "§2, p. 4",
    param: ["state", "State dim N", 2, 64, 1, 16, "N"],
    tex: (n) =>
      `A\\ \\text{diagonal},\\quad \\text{state}=D\\times N=5\\times${fmt(n, 0)}=${fmt(5 * n, 0)}\\ \\text{(Fig. 1 scale)}`,
    draw: (n, u) => [
      ...grid("amat", -5.4, 0.2, 7, 7, 0.44, COLORS.blue, (i, j) =>
        i === j ? 0.55 + 0.45 * u : 0.07,
      ),
      X("la", -5.4, 2.5, "A\\ \\text{(diagonal)}", COLORS.blue, 16),
      ...Array.from({ length: 5 }, (_, dch) =>
        R(
          `chan-${dch}`,
          -1.6,
          1.9 - dch * 0.85,
          0.6 + Math.min(4.6, n / 9) * (0.4 + 0.6 * u),
          0.58,
          COLORS.green,
          0.75,
        ),
      ),
      ...Array.from({ length: 5 }, (_, dch) =>
        W(`cl-${dch}`, -2.7, 1.9 - dch * 0.85, `ch ${dch + 1}`, COLORS.muted, 13),
      ),
      X("lc", 1.6, 2.9, "D\\ \\text{channels} \\times N\\ \\text{state}", COLORS.green, 16),
      X("cost", 4.9, -2.3, "O(BLDN)\\ \\text{naive cost}", COLORS.orange, 16),
      X("cost2", 4.9, -3.1, "\\text{do not materialize }h\\text{ in HBM}", COLORS.muted, 14),
    ],
  }),
  make({
    slug: "selection-mechanism",
    title: "Selection: Δ, B, C depend on input",
    concept: "Input-dependent (selective) SSM, S6",
    explanation:
      "Making Δ, B, C functions of the current token turns the LTI SSM time-varying, so it can focus on or ignore inputs.",
    citation: "§3.2, pp. 5–6, Alg. 2",
    param: ["strength", "Selectivity strength", 0, 1, 0.05, 0.8, "s"],
    tex: (s) => `B_t,C_t,\\Delta_t=f(x_t),\\quad \\text{strength}=${fmt(s)}\\ (0=\\text{LTI})`,
    draw: (s, u) => {
      const rel = [0.15, 0.9, 0.1, 0.2, 1, 0.12, 0.85, 0.18, 0.95, 0.1];
      const hot = Math.min(9, Math.floor(u * 10));
      return [
        ...tokens(
          "tok",
          rel.map((_, i) => `x${i}`),
          -6.8,
          2.2,
          1.15,
          (i) => (rel[i] ?? 0) > 0.5,
          COLORS.blue,
        ),
        O("cursor", -6.8 + hot * 1.29, 3.05, 0.14, COLORS.yellow),
        ...bars(
          "delta",
          rel.map((r) => 0.35 + 2.5 * (0.5 + s * (r - 0.5))),
          -6.8,
          -2.5,
          0.72,
          0.57,
          COLORS.orange,
          hot,
        ),
        X("ld", -3.4, 0.9, "\\Delta_t\\ \\text{per token}", COLORS.orange, 16),
        L("lti", -7.3, -0.85, 5.6, -0.85, COLORS.red),
        X("ll", 6.3, -0.85, "\\text{LTI}", COLORS.red, 14),
        X("note", 3.4, 1.1, "B_t,C_t\\ \\text{also input-dependent}", COLORS.green, 15),
        X("note2", 3.4, 0.2, "\\Rightarrow\\text{no convolution; use scan}", COLORS.purple, 15),
      ];
    },
  }),
  make({
    slug: "selective-copying",
    title: "Selective copying needs content awareness",
    concept: "Selective copying task",
    explanation:
      "Relevant tokens appear at random spacings among distractors; only a content-aware model can remember just those.",
    citation: "§3.1, p. 5; §4.1.1, p. 10",
    param: ["noise", "Distractor tokens", 2, 24, 1, 8, "m"],
    tex: (m) =>
      `\\text{copy colored tokens, ignore }${fmt(m, 0)}\\ \\text{distractors at random spacing}`,
    draw: (m, u) => {
      const total = Math.min(14, 4 + Math.round(m / 2));
      const keep = new Set([1, 4, 7, 11].filter((i) => i < total));
      const seen = Math.floor(u * total);
      return [
        ...tokens(
          "in",
          Array.from({ length: total }, (_, i) => (keep.has(i) ? "●" : "○")),
          -7 + (14 - total) * 0.42,
          2.1,
          0.78,
          (i) => keep.has(i) && i <= seen,
          COLORS.green,
        ),
        X("li", 0, 3.05, "\\text{input: remember ●, filter ○}", COLORS.fg, 16),
        ...Array.from({ length: 4 }, (_, i) =>
          R(
            `slot-${i}`,
            -2.7 + i * 1.5,
            0.2,
            1.15,
            0.85,
            u * 4 > i ? COLORS.green : COLORS.muted,
            u * 4 > i ? 0.95 : 0.3,
          ),
        ),
        X("ls", 0, 1.15, "\\text{compressed state}", COLORS.green, 15),
        ...tokens(
          "out",
          ["●", "●", "●", "●"],
          -2.7,
          -1.7,
          1.15,
          (i) => u > 0.55 + i * 0.1,
          COLORS.purple,
        ),
        X("lo", 0, -2.7, "\\text{output after the gap, in order}", COLORS.purple, 15),
        X("fail", 5.6, 0.2, "\\text{LTI: spacing not fixed}", COLORS.red, 14),
      ];
    },
  }),
  make({
    slug: "induction-heads",
    title: "Induction heads: recall from context",
    concept: "Induction heads / associative recall",
    explanation:
      "Seeing A again should retrieve the B that followed A earlier; Mamba extrapolates this from 256 to 1M tokens.",
    citation: "§3.1, p. 5; §4.1.2, p. 10",
    param: ["loglen", "log2 context length", 6, 20, 1, 8, "\\log_2 L"],
    tex: (l) =>
      `L=2^{${fmt(l, 0)}}=${fmt(2 ** l, 0)}\\ \\text{tokens (train 256, test to 1M in paper)}`,
    draw: (l, u) => [
      ...tokens(
        "seq",
        ["Harry", "Potter", "…", "…", "Harry", "?"],
        -6.4,
        2,
        1.85,
        (i) => i === 0 || i === 4,
        COLORS.blue,
      ),
      V("recall", 1.4, 1.35, -4.2, 1.35, COLORS.yellow),
      X("lr", -1.4, 0.75, "\\text{recall: Harry}\\to\\text{Potter}", COLORS.yellow, 16),
      ...tokens("ans", ["Potter"], 4.6, 2, 1.85, () => u > 0.5, COLORS.green),
      ...bars(
        "extra",
        [1.1, 2.2, 3.3],
        -5.8,
        -2.6,
        1.15,
        0.9,
        COLORS.purple,
        l > 14 ? 2 : l > 9 ? 1 : 0,
      ),
      W("e0", -5.8, -3.05, "train 256", COLORS.fg, 13),
      W("e1", -3.75, -3.05, "×16", COLORS.fg, 13),
      W("e2", -1.7, -3.05, "1M (×4000)", COLORS.fg, 13),
      X("note", 3.9, -1.4, "\\text{others: }\\le2\\times\\ \\text{extrapolation}", COLORS.red, 15),
      X("note2", 3.9, -2.4, "\\text{Mamba: perfect to 1M}", COLORS.green, 15),
    ],
  }),
  make({
    slug: "delta-gating",
    title: "Δ is a gate: focus or persist",
    concept: "Δ as generalized RNN gating",
    explanation:
      "Large Δ resets state toward the current input; small Δ persists state and ignores it — Theorem 1's gated-RNN form.",
    citation: "§3.5.1–§3.5.2, pp. 8–9, Thm. 1",
    param: ["gate", "Gate g (from Δ)", 0, 1, 0.05, 0.5, "g"],
    tex: (g) =>
      `h_t=(1-g)h_{t-1}+gx_t,\\quad g=${fmt(g)}\\ (g{\\to}0\\ \\text{persist},\\ g{\\to}1\\ \\text{reset})`,
    draw: (g, u) => [
      R("hold", -5.2, -0.6, 2.6, 3.2 * (1 - g) * (0.5 + 0.5 * u) + 0.15, COLORS.blue, 0.85),
      R("new", -1.2, -0.6, 2.6, 3.2 * g * (0.5 + 0.5 * u) + 0.15, COLORS.orange, 0.9),
      X("lh", -5.2, 2.6, "(1-g)h_{t-1}", COLORS.blue, 17),
      X("ln", -1.2, 2.6, "gx_t", COLORS.orange, 17),
      W("plus", -3.2, 0.6, "+", COLORS.fg, 26),
      V("arr", 0.5, 0.6, 2.2, 0.6, COLORS.yellow),
      R("out", 3.9, -0.6, 2.6, 2.2, COLORS.green, 0.4 + 0.5 * u),
      X("lo", 3.9, 0.6, "h_t", COLORS.green, 20),
      L("base", -6.8, -2.2, 5.6, -2.2, COLORS.muted),
      X(
        "bnd",
        0,
        -3.1,
        "\\text{boundary: }\\Delta\\to\\infty\\ \\text{resets between packed documents}",
        COLORS.muted,
        14,
      ),
    ],
  }),
  make({
    slug: "mamba-block",
    title: "One homogeneous Mamba block",
    concept: "Simplified architecture (no attention/MLP)",
    explanation:
      "The block merges H3-style SSM gating with the MLP: expand by E, conv+SSM branch gated by a SiLU branch, repeat.",
    citation: "§3.4, pp. 7–8, Fig. 3",
    param: ["expand", "Expansion E", 1, 4, 0.5, 2, "E"],
    tex: (e) =>
      `E=${fmt(e, 1)}:\\ \\text{projections }3ED^2,\\ \\text{no attention, no MLP blocks}`,
    draw: (e, u) => {
      const wdt = 1.1 + e * 0.55;
      return [
        R("inp", -6.6, 0, 1.5, 1.1, COLORS.muted, 0.8),
        W("li", -6.6, 0, "x (D)", COLORS.fg, 14),
        R("proj", -4.3, 0, 1.7, 2.6, COLORS.blue, 0.7),
        W("lp", -4.3, 0, "linear", COLORS.fg, 14),
        R("conv", -1.6, 1.25, wdt, 0.85, COLORS.purple, 0.85),
        W("lc", -1.6, 1.25, "conv", COLORS.fg, 14),
        R("ssm", 1.3, 1.25, wdt, 0.85, COLORS.green, 0.45 + 0.5 * u),
        W("ls", 1.3, 1.25, "selective SSM", COLORS.fg, 13),
        R("silu", -0.1, -1.25, wdt + 1.4, 0.85, COLORS.orange, 0.85),
        W("lg", -0.1, -1.25, "SiLU gate", COLORS.fg, 14),
        O("mul", 3.6, 0, 0.42, COLORS.yellow, 0.95),
        W("lm", 3.6, 0, "×", COLORS.fg, 20),
        R("outp", 5.7, 0, 1.7, 1.6, COLORS.blue, 0.7),
        W("lo", 5.7, 0, "linear → y", COLORS.fg, 13),
        V("e1", -5.8, 0, -5.2, 0, COLORS.muted),
        V("e2", -3.4, 0.9, -2.5, 1.25, COLORS.muted),
        V("e3", -0.6, 1.25, 0.3, 1.25, COLORS.muted),
        V("e4", 2.6, 1.1, 3.4, 0.35, COLORS.muted),
        V("e5", 2.2, -1.1, 3.4, -0.35, COLORS.muted),
        V("e6", 4.05, 0, 4.8, 0, COLORS.muted),
        X(
          "rep",
          0,
          -2.9,
          "\\text{repeat block + norm + residual, homogeneously}",
          COLORS.muted,
          15,
        ),
      ];
    },
  }),
  make({
    slug: "selective-scan",
    title: "Hardware-aware selective scan",
    concept: "Kernel fusion, parallel scan, recomputation",
    explanation:
      "Keep the expanded state in fast SRAM, fuse the scan kernel, parallelize with a scan, and recompute states in backward.",
    citation: "§3.3.2, p. 7; Fig. 1, p. 3",
    param: ["loglen", "log2 sequence length", 6, 20, 1, 12, "\\log_2 L"],
    tex: (l) =>
      `L=2^{${fmt(l, 0)}}:\\ \\text{linear in }L,\\ \\text{constant time/step at inference (no KV cache)}`,
    draw: (l, u) => [
      R("hbm", -5.3, 0.1, 3.4, 3.6, COLORS.red, 0.35),
      W("lh", -5.3, 2.35, "GPU HBM (slow, big)", COLORS.red, 14),
      R("sram", 0.6, 0.1, 3.1, 2.2, COLORS.green, 0.3 + 0.45 * u),
      W("ls", 0.6, 1.65, "SRAM (fast, small)", COLORS.green, 14),
      X("scan", 0.6, 0.35, "\\text{discretize + scan }h", COLORS.green, 15),
      X("scan2", 0.6, -0.55, "\\text{recompute in backward}", COLORS.muted, 13),
      V("load", -3.5, 1.1, -1.1, 1.1, COLORS.yellow),
      W("ll", -2.3, 1.5, "Δ,A,B,C", COLORS.yellow, 13),
      V("store", -1.1, -0.9, -3.5, -0.9, COLORS.blue),
      W("lo", -2.3, -1.3, "y only", COLORS.blue, 13),
      ...bars("mem", [3.3, 0.8 + (l - 6) * 0.06], 3.9, -2.5, 0.95, 0.65, COLORS.orange, 1),
      W("m0", 4.35, -2.95, "naive h", COLORS.fg, 13),
      W("m1", 5.95, -2.95, "fused", COLORS.fg, 13),
      X("cap", 5.1, 2.4, "\\text{memory traffic}", COLORS.orange, 15),
      X("par", 5.1, 1.4, "\\text{parallel scan}", COLORS.purple, 15),
    ],
  }),
];
