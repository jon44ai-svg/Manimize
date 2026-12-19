import { COLORS, fmt } from "../shared.js";
import {
  bars,
  box,
  conceptList,
  curve,
  defineConcept,
  dot,
  frame,
  line,
  panel,
  px,
  py,
  rect,
  slider,
  txt,
} from "./attention.js";
import type { ConceptViz } from "./index.js";

/**
 * Scaling Laws for Neural Language Models (Kaplan et al., 2020),
 * arXiv:2001.08361 — 10 original concept visualizations. Fitted
 * constants are the paper's WebText2 values (§1.2); scenes are
 * illustrative re-plots of the equations, not copied figures.
 */
const ALPHA_N = 0.076;
const ALPHA_D = 0.095;
const ALPHA_C = 0.05;
const LOG_NC = Math.log10(8.8e13);
const LOG_DC = Math.log10(5.4e13);
const LOG_CC = Math.log10(3.1e8);
/** L(N) with N = 10^logN (Eq. 1.1). */
const lossN = (logN: number): number => 10 ** ((LOG_NC - logN) * ALPHA_N);
/** L(D) with D = 10^logD tokens (Eq. 1.2). */
const lossD = (logD: number): number => 10 ** ((LOG_DC - logD) * ALPHA_D);
/** L(Cmin) with Cmin = 10^logC PF-days (Eq. 1.3). */
const lossC = (logC: number): number => 10 ** ((LOG_CC - logC) * ALPHA_C);
/** Joint L(N, D) (Eq. 1.5): plateaus at L(D) as N grows and vice versa. */
const lossND = (logN: number, logD: number): number =>
  (10 ** ((LOG_NC - logN) * (ALPHA_N / ALPHA_D)) + 10 ** (LOG_DC - logD)) ** ALPHA_D;
/** Learning curve L(N, Smin) (Eq. 1.6/5.6), Sc = 2.1e3, alpha_S = 0.76. */
const lossNS = (logN: number, logS: number): number =>
  (10 ** ((LOG_NC - logN) * (ALPHA_N / 0.76)) + 10 ** (Math.log10(2.1e3) - logS)) ** 0.76;
/** First x in [x0, x1] where fn(x) <= target (for crossing markers). */
const crossX = (fn: (x: number) => number, target: number, x0: number, x1: number): number => {
  for (let i = 0; i <= 200; i++) {
    const x = x0 + ((x1 - x0) * i) / 200;
    if (fn(x) <= target) return x;
  }
  return x1;
};

export const scalingConcepts: readonly ConceptViz[] = conceptList(
  "scaling-laws",
  "Scaling Laws for Neural Language Models",
  "2001.08361",
  "concept-scaling",
  [
    defineConcept(
      "Power law in model size",
      "Loss falls as a smooth power law in non-embedding parameters N; doubling N multiplies loss by about 0.95.",
      "§1.2, Eq. (1.1), p. 4",
      slider("logN", "log10 N (non-embedding params)", 3, 10, 0.1, 7),
      (v) => `L(N)=(N_c/N)^{0.076},\\quad N=10^{${fmt(v, 1)}},\\ L=${fmt(lossN(v))}`,
      (v, u) => {
        const sweep = 3 + u * 7;
        return [
          ...panel("log10 N", "test loss L (nats)"),
          curve("law", lossN, 3, 10, 1.8, 7, COLORS.blue, 3.5),
          line("marker", px(v, 3, 10), -2.7, px(v, 3, 10), py(lossN(v), 1.8, 7), COLORS.yellow, 2),
          dot("at", px(v, 3, 10), py(lossN(v), 1.8, 7), COLORS.yellow),
          dot("sweep", px(sweep, 3, 10), py(lossN(sweep), 1.8, 7), COLORS.green),
          ...[4, 5, 6, 7, 8, 9].map((logN, i) =>
            dot(
              `shape-${i}`,
              px(logN, 3, 10),
              py(lossN(logN) * (1 + (i % 2 === 0 ? 0.02 : -0.02)), 1.8, 7),
              COLORS.purple,
            ),
          ),
          txt(
            "note",
            0,
            2.85,
            "straight line on log-log axes over ~6 orders of magnitude in N",
            COLORS.muted,
            12,
          ),
          txt(
            "note2",
            3.2,
            py(5.6, 1.8, 7),
            "purple dots: different shapes, same N → same loss",
            COLORS.purple,
            12,
            "left",
          ),
          txt(
            "note3",
            0,
            -3.45,
            "doubling N: loss × 2^-0.076 ≈ 0.95 (diminishing, predictable returns)",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Power law in dataset size",
      "With early stopping, loss falls as a power law in dataset tokens D when the model is large enough.",
      "§1.2, Eq. (1.2), p. 4; §3.3, p. 9",
      slider("logD", "log10 D (dataset tokens)", 6, 11, 0.1, 9),
      (v) =>
        `L(D)=(D_c/D)^{0.095},\\quad D=10^{${fmt(v, 1)}}\\ \\mathrm{tokens},\\ L=${fmt(lossD(v))}`,
      (v, u) => {
        const subsets = [7, 7.5, 8, 8.5, 9, 9.5, 10];
        const hl = Math.min(subsets.length - 1, Math.floor(u * subsets.length));
        return [
          ...panel("log10 D (tokens)", "early-stopped test loss"),
          curve("law", lossD, 6, 11, 1.8, 5.6, COLORS.green, 3.5),
          ...subsets.map((logD, i) =>
            dot(
              `sub-${i}`,
              px(logD, 6, 11),
              py(lossD(logD), 1.8, 5.6),
              i === hl ? COLORS.yellow : COLORS.orange,
            ),
          ),
          line(
            "marker",
            px(v, 6, 11),
            -2.7,
            px(v, 6, 11),
            py(lossD(v), 1.8, 5.6),
            COLORS.yellow,
            2,
          ),
          txt(
            "note",
            0,
            2.85,
            "train on fixed subsets; stop when test loss stops decreasing",
            COLORS.muted,
            12,
          ),
          txt(
            "note2",
            0,
            -3.45,
            "data bottleneck: more parameters cannot beat L(D) at fixed D",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Power law in compute budget",
      "Optimally allocated compute Cmin buys loss as a power law; most training runs sit above the frontier.",
      "§1.2, Eq. (1.3), p. 4",
      slider("logC", "log10 Cmin (PF-days)", -3, 3, 0.1, 0),
      (v) => `L(C_{\\min})=(C_c/C_{\\min})^{0.050},\\quad C\\approx 6NBS,\\ L=${fmt(lossC(v))}`,
      (v, u) => {
        const sweep = -3 + u * 6;
        const inefficient = [-2, -1, 0, 1, 2].map((logC, i) => ({
          logC,
          loss: lossC(logC) * (1.12 + 0.05 * ((i * 7) % 3)),
        }));
        return [
          ...panel("log10 Cmin (PF-days)", "test loss L"),
          curve("frontier", lossC, -3, 3, 1.7, 4.4, COLORS.orange, 3.5),
          ...inefficient.map((p, i) =>
            dot(`run-${i}`, px(p.logC, -3, 3), py(p.loss, 1.7, 4.4), COLORS.red),
          ),
          dot("at", px(v, -3, 3), py(lossC(v), 1.7, 4.4), COLORS.yellow),
          dot("sweep", px(sweep, -3, 3), py(lossC(sweep), 1.7, 4.4), COLORS.green),
          txt(
            "note",
            0,
            2.85,
            "orange = compute-efficient frontier; red = suboptimal runs",
            COLORS.muted,
            12,
          ),
          txt("note2", 0, -3.45, "holds across ~8 orders of magnitude in Cmin", COLORS.muted, 12),
        ];
      },
    ),
    defineConcept(
      "Joint loss and overfitting",
      "L(N, D) plateaus when either factor is held fixed; scaling N by 8x needs only about 5x more data.",
      "§1.2, Eq. (1.5), p. 5; §4, pp. 10-11",
      slider("logD", "log10 D (dataset tokens)", 7, 11, 0.1, 9),
      (v) =>
        `L(N,D)=\\left[(N_c/N)^{\\alpha_N/\\alpha_D}+D_c/D\\right]^{\\alpha_D},\\ D=10^{${fmt(v, 1)}}`,
      (v, u) => {
        const sweep = 5 + u * 5;
        return [
          ...panel("log10 N", "test loss L(N, D)"),
          curve("d-small", (logN) => lossND(logN, v - 1), 5, 10, 1.9, 5.4, COLORS.red),
          curve("d-mid", (logN) => lossND(logN, v), 5, 10, 1.9, 5.4, COLORS.yellow, 3.5),
          curve("d-large", (logN) => lossND(logN, v + 1), 5, 10, 1.9, 5.4, COLORS.green),
          dot("sweep", px(sweep, 5, 10), py(lossND(sweep, v), 1.9, 5.4), COLORS.yellow),
          txt(
            "l1",
            4.4,
            py(lossND(9.6, v - 1), 1.9, 5.4) + 0.28,
            "D/10: overfits, plateaus",
            COLORS.red,
            12,
            "left",
          ),
          txt(
            "l2",
            4.4,
            py(lossND(9.6, v), 1.9, 5.4) + 0.28,
            "D (slider)",
            COLORS.yellow,
            12,
            "left",
          ),
          txt("l3", 4.4, py(lossND(9.6, v + 1), 1.9, 5.4) + 0.28, "10·D", COLORS.green, 12, "left"),
          txt(
            "note",
            0,
            -3.45,
            "penalty depends on N^0.74/D — scale N and D in tandem",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Shape independence at fixed size",
      "At fixed non-embedding parameter count, depth/width/heads change loss by only a few percent.",
      "§3.1, Fig. 5, p. 8",
      slider("logRatio", "log2 depth/width ratio", -2, 2, 0.1, 0),
      (v) => `L\\approx f(N)\\ \\mathrm{only},\\quad \\mathrm{depth/width}=2^{${fmt(v, 1)}}`,
      (v, u) => {
        const layers = Math.max(1, Math.min(24, Math.round(6 * 2 ** v)));
        const width = 3.6 / Math.sqrt(layers / 6);
        const loss = (r: number): number => 3 + 0.09 * r * r;
        const sweep = -2 + u * 4;
        return [
          ...panel("log2 depth/width", "test loss at fixed N"),
          curve("flat", loss, -2, 2, 2.7, 3.6, COLORS.purple, 3.5),
          dot("at", px(v, -2, 2), py(loss(v), 2.7, 3.6), COLORS.yellow),
          dot("sweep", px(sweep, -2, 2), py(loss(sweep), 2.7, 3.6), COLORS.green),
          ...Array.from({ length: layers }, (_, i) =>
            rect(
              `layer-${i}`,
              5.1,
              2.2 - ((i + 0.5) * 4.4) / layers,
              width,
              4.4 / layers - 0.05,
              COLORS.purple,
              0.75,
            ),
          ),
          txt("note", 5.1, -2.55, `${layers} layers, same N`, COLORS.muted, 12),
          txt(
            "note2",
            -2.2,
            2.85,
            "scale matters; shape (within reason) barely does",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Larger models are more sample efficient",
      "Bigger models reach a target loss with far fewer tokens and optimization steps than small ones.",
      "§1.1, Fig. 2, pp. 3-4",
      slider("logN", "log10 N (middle model)", 5, 9, 0.1, 7),
      (v) => `N=10^{${fmt(v, 1)}}:\\ \\mathrm{same\\ loss,\\ fewer\\ tokens}`,
      (v, u) => {
        const sizes = [v - 1, v, v + 1];
        const colors = [COLORS.red, COLORS.yellow, COLORS.green];
        const target = lossND(v + 1, 9.3);
        const reveal = 7 + u * 4;
        return [
          ...panel("log10 tokens processed", "test loss"),
          line(
            "target",
            -6.6,
            py(target, 2, 5.8),
            6.6,
            py(target, 2, 5.8),
            COLORS.muted,
            1.5,
            0.8,
            [6, 4],
          ),
          ...sizes.map((logN, i) =>
            curve(
              `run-${i}`,
              (logD) => lossND(logN, Math.min(logD, reveal)),
              7,
              11,
              2,
              5.8,
              colors[i] ?? COLORS.blue,
              i === 1 ? 3.5 : 2.5,
            ),
          ),
          ...sizes.map((logN, i) => {
            const at = crossX((logD) => lossND(logN, logD), target, 7, 11);
            return dot(`cross-${i}`, px(at, 7, 11), py(target, 2, 5.8), colors[i] ?? COLORS.blue);
          }),
          ...["N/10", "N (slider)", "10·N reaches target first"].map((label, i) =>
            txt(
              `l${i}`,
              3.4,
              py(lossND(sizes[i] ?? v, 10.8), 2, 5.8) + 0.3,
              label,
              colors[i] ?? COLORS.blue,
              12,
              "left",
            ),
          ),
          txt(
            "note",
            0,
            -3.45,
            "dots: tokens needed to hit the dashed target loss",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Critical batch size",
      "The ideal batch size depends only on the loss: Bcrit roughly doubles for every 13% drop in loss.",
      "§5.1, Eq. (1.4), pp. 5, 12",
      slider("loss", "Target loss L", 1.6, 4, 0.05, 2.5),
      (v) => `B_{\\mathrm{crit}}(L)\\approx 2\\times10^8\\,L^{-4.8},\\quad L=${fmt(v)}`,
      (v, u) => {
        const logBcrit = (loss: number): number => Math.log10(2e8) - 4.8 * Math.log10(loss);
        const sweep = 1.6 + u * 2.4;
        return [
          ...panel("loss L", "log10 Bcrit (tokens)"),
          curve("bcrit", logBcrit, 1.6, 4, 5.2, 7.6, COLORS.pink, 3.5),
          line(
            "marker",
            px(v, 1.6, 4),
            -2.7,
            px(v, 1.6, 4),
            py(logBcrit(v), 5.2, 7.6),
            COLORS.yellow,
            2,
          ),
          dot("at", px(v, 1.6, 4), py(logBcrit(v), 5.2, 7.6), COLORS.yellow),
          dot("sweep", px(sweep, 1.6, 4), py(logBcrit(sweep), 5.2, 7.6), COLORS.green),
          txt(
            "note",
            0,
            2.85,
            `at L = ${fmt(v)}: Bcrit ≈ 10^${fmt(logBcrit(v), 1)} tokens`,
            COLORS.yellow,
            13,
          ),
          txt(
            "note2",
            0,
            -3.45,
            "B << Bcrit wastes parallelism; B >> Bcrit wastes compute",
            COLORS.muted,
            12,
          ),
          txt(
            "note3",
            0,
            -3.85,
            "independent of model size except through the loss",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Universal learning curves",
      "Training curves follow a predictable power law in steps, so early loss extrapolates to much longer training.",
      "§5, Eq. (1.6)/(5.6), pp. 5, 13",
      slider("logS", "log10 Smin (steps at Bcrit)", 3, 6, 0.1, 4),
      (v) =>
        `L(N,S_{\\min})=\\left[(N_c/N)^{\\alpha_N/\\alpha_S}+S_c/S_{\\min}\\right]^{0.76},\\ S_{\\min}=10^{${fmt(v, 1)}}`,
      (v, u) => {
        const sizes = [6, 7, 8];
        const colors = [COLORS.red, COLORS.yellow, COLORS.green];
        const seenUntil = 3 + u * 1.5;
        return [
          ...panel("log10 Smin", "test loss (infinite-data limit)"),
          ...sizes.flatMap((logN, i) => [
            curve(
              `seen-${i}`,
              (logS) => lossNS(logN, logS),
              3,
              seenUntil,
              2,
              5,
              colors[i] ?? COLORS.blue,
              3,
            ),
            curve(
              `extra-${i}`,
              (logS) => lossNS(logN, logS),
              seenUntil,
              6,
              2,
              5,
              colors[i] ?? COLORS.blue,
              2,
              [6, 4],
            ),
          ]),
          line("marker", px(v, 3, 6), -2.7, px(v, 3, 6), 2.35, COLORS.yellow, 1.5, 0.7),
          dot("at", px(v, 3, 6), py(lossNS(7, v), 2, 5), COLORS.yellow),
          txt(
            "note",
            0,
            2.85,
            "solid = observed early curve; dashed = power-law extrapolation",
            COLORS.muted,
            12,
          ),
          txt("l1", 4.2, py(lossNS(6, 5.8), 2, 5) + 0.3, "N=10^6", COLORS.red, 12, "left"),
          txt("l2", 4.2, py(lossNS(7, 5.8), 2, 5) + 0.3, "N=10^7", COLORS.yellow, 12, "left"),
          txt("l3", 4.2, py(lossNS(8, 5.8), 2, 5) + 0.3, "N=10^8", COLORS.green, 12, "left"),
        ];
      },
    ),
    defineConcept(
      "Optimal compute allocation",
      "Spend extra compute mostly on a larger model, stop far short of convergence: N grows as C^0.73, steps as C^0.03.",
      "§6, Eqs. (1.7)-(1.8)/(6.1)-(6.2), pp. 5, 14-15",
      slider("logC", "log10 Cmin growth (x10^n)", 0, 6, 0.1, 3),
      (v) =>
        `C_{\\min}\\times10^{${fmt(v, 1)}}:\\ N\\propto C_{\\min}^{0.73},\\ B\\propto C_{\\min}^{0.24},\\ S\\propto C_{\\min}^{0.03}`,
      (v, u) => {
        const parts = [
          { label: "model N", exponent: 0.73, color: COLORS.blue },
          { label: "batch B", exponent: 0.24, color: COLORS.purple },
          { label: "steps S", exponent: 0.03, color: COLORS.red },
          { label: "data D = B·S", exponent: 0.27, color: COLORS.green },
        ];
        const growth = parts.map((p) => p.exponent * v * (0.35 + 0.65 * u));
        return [
          txt(
            "note",
            0,
            2.85,
            `compute ×10^${fmt(v, 1)}: optimal growth of each factor (log10)`,
            COLORS.muted,
            13,
          ),
          ...bars("alloc", growth, -5.6, -2.2, 11.2, 1, COLORS.blue, 1),
          ...parts.flatMap((p, i) => [
            rect(
              `alloc-c-${i}`,
              -5.6 + (i + 0.5) * 2.8,
              -2.2 + Math.max(0.03, growth[i] ?? 0) / 2,
              2.66,
              Math.max(0.03, growth[i] ?? 0),
              p.color,
              0.9,
            ),
            txt(`alloc-l-${i}`, -5.6 + (i + 0.5) * 2.8, -2.6, p.label, COLORS.fg, 13),
            txt(
              `alloc-v-${i}`,
              -5.6 + (i + 0.5) * 2.8,
              -2.05 + (growth[i] ?? 0),
              `×10^${fmt(p.exponent * v, 1)}`,
              p.color,
              13,
            ),
          ]),
          ...box(
            "stop",
            0,
            1.55,
            7.6,
            0.85,
            "train very large, stop significantly short of convergence",
            COLORS.orange,
            0.3,
          ),
          txt(
            "note2",
            0,
            -3.45,
            "serial training time barely grows; parallelism (batch) absorbs the rest",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Transfer with a constant offset",
      "Loss on other distributions improves in parallel with training loss, paying a roughly constant penalty.",
      "§3.2.2, Fig. 8, pp. 9-10",
      slider("logN", "log10 N", 4, 10, 0.1, 7),
      (v) =>
        `L_{\\mathrm{other}}(N)\\approx L_{\\mathrm{train}}(N)+\\Delta,\\quad N=10^{${fmt(v, 1)}}`,
      (v, u) => {
        const offsets = [
          { label: "training distribution", delta: 0, color: COLORS.green },
          { label: "near distribution (+0.15)", delta: 0.15, color: COLORS.blue },
          { label: "far distribution (+0.45)", delta: 0.45, color: COLORS.red },
        ];
        const sweep = 4 + u * 6;
        return [
          ...panel("log10 N", "test loss"),
          ...offsets.map((o, i) =>
            curve(
              `dist-${i}`,
              (logN) => lossN(logN) + o.delta,
              4,
              10,
              1.8,
              4.4,
              o.color,
              i === 0 ? 3.5 : 2.5,
            ),
          ),
          line("marker", px(v, 4, 10), -2.7, px(v, 4, 10), 2.35, COLORS.yellow, 1.5, 0.7),
          ...offsets.map((o, i) =>
            dot(`at-${i}`, px(v, 4, 10), py(lossN(v) + o.delta, 1.8, 6.2), o.color),
          ),
          dot("sweep", px(sweep, 4, 10), py(lossN(sweep), 1.8, 6.2), COLORS.yellow),
          ...offsets.map((o, i) =>
            txt(
              `l-${i}`,
              3.1,
              py(lossN(9.7) + o.delta, 1.8, 6.2) + 0.3,
              o.label,
              o.color,
              12,
              "left",
            ),
          ),
          ...frame(
            "gap",
            px(v, 4, 10),
            (py(lossN(v), 1.8, 6.2) + py(lossN(v) + 0.45, 1.8, 6.2)) / 2,
            0.5,
            py(lossN(v) + 0.45, 1.8, 6.2) - py(lossN(v), 1.8, 6.2),
            COLORS.yellow,
          ),
          txt(
            "note",
            0,
            -3.45,
            "generalization tracks in-distribution loss, not training phase",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
  ],
);
