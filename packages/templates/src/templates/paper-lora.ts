import type { Particle, RectNode, SceneNode } from "@manimize/ir/frame";
import { mulberry32 } from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * LoRA — Hu et al. 2021 (arXiv:2106.09685).
 * Freeze the pretrained W₀; learn only a low-rank update ΔW = BA
 * (B: d×r, A: r×d, r ≪ d), scaled by α/r. Trainable params collapse
 * from d² to 2dr, and at inference ΔW merges into W₀ — same matrix,
 * zero added latency. The ΔW cells below are the actual seeded
 * low-rank product of the displayed B and A factors.
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 10;
const PARAMS = [
  { key: "rank", label: "Rank r", min: 1, max: 64, step: 1, default: 8, tex: "r" },
  { key: "dim", label: "Matrix size d", min: 256, max: 4096, step: 256, default: 1024, tex: "d" },
  { key: "alpha", label: "Alpha scaling", min: 1, max: 64, step: 1, default: 16, tex: "\\alpha" },
] as const;

/* ---- small deterministic helpers (duplicated per paper template) ---- */
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, t: number): number => {
  const u = clamp01((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const rect = (n: RectNode): SceneNode => n;
const texC = (
  id: string,
  x: number,
  y: number,
  tex: string,
  color: string,
  fontSize = 17,
): SceneNode => ({
  id,
  kind: "tex",
  at: [x, y],
  tex,
  align: "center",
  style: { fill: color, fontSize },
});
const textC = (
  id: string,
  x: number,
  y: number,
  text: string,
  color: string,
  fontSize = 20,
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text,
  align: "center",
  style: { fill: color, fontSize },
});

/* Seeded factor values in [-1, 1]; ΔW is their true rank-r product. */
const MAXN = 8;
const MAXR = 8;
const seeded = (seed: number, n: number): number[] => {
  const rand = mulberry32(seed);
  return Array.from({ length: n }, () => rand() * 2 - 1);
};
const W_VALS = seeded(2106, MAXN * MAXN);
const B_VALS = seeded(6096, MAXN * MAXR);
const A_VALS = seeded(9685, MAXR * MAXN);

const fmtCount = (v: number): string =>
  v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3)}k` : `${Math.round(v)}`;

export const paperLora = defineTemplate({
  id: "paper-lora",
  title: "LoRA (Hu et al. 2021)",
  description:
    "LoRA: freeze pretrained W₀, train only low-rank ΔW=(α/r)BA with r≪d; params fall d²→2dr and ΔW merges at inference with no added latency (arXiv:2106.09685).",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => {
    const r = Math.round(num(p, "rank"));
    const d = Math.round(num(p, "dim"));
    const alpha = num(p, "alpha");
    return [
      `h = W_0x + \\frac{\\alpha}{r}BAx,\\quad \\frac{\\alpha}{r} = ${fmt(alpha / r)}`,
      `\\text{trainable: } 2dr = ${fmtCount(2 * d * r)} \\text{ vs } d^2 = ${fmtCount(d * d)} \\;(${fmt((200 * r) / d)} \\%)`,
      `W' = W_0 + \\frac{\\alpha}{r}BA \\quad \\text{(merged: no extra latency)}`,
    ];
  },
  build: (p, t) => {
    const r = Math.round(num(p, "rank"));
    const d = Math.round(num(p, "dim"));
    const alpha = num(p, "alpha");
    const scale = alpha / r;
    const n = d <= 512 ? 6 : d <= 1024 ? 7 : 8; // displayed grid resolution
    const rc = Math.min(MAXR, Math.max(1, Math.round(1 + 7 * Math.sqrt(r / 64)))); // shown rank cols/rows
    const thin = Math.min(0.85, 0.16 + 1.15 * Math.sqrt(r / d)); // B/A thickness ∝ √(r/d)

    // Phases: freeze → train B,A → form ΔW=BA → merge into W′.
    const freezeP = 1 - smooth(1.8, 2.3, t);
    const trainP = smooth(2, 2.6, t) * (1 - smooth(5.4, 6, t));
    const formP = smooth(5.4, 7.6, t);
    const mergeP = smooth(7.8, 9.2, t);
    const sweep = Math.floor((((t - 2) / 0.45) % rc) + rc) % rc; // active rank slice while training

    const S = 2.9; // big-matrix side
    const CY = 0.72;
    const W_CX = -5.95;
    const B_CX = -3.62;
    const A_CX = -1.55;
    const D_CX = 1.95;
    const cell = S / n;
    const nodes: SceneNode[] = [];

    nodes.push(
      texLabel("title", -7.8, 4.18, "\\text{LoRA: Low-Rank Adaptation}", COLORS.yellow, 23),
      texLabel("cite", 4.35, 4.18, "\\text{Hu et al. 2021 · arXiv:2106.09685}", COLORS.muted, 15),
      texLabel(
        "eq",
        -7.8,
        3.58,
        `h = W_0x + \\frac{\\alpha}{r}BAx,\\quad r=${r} \\ll d=${d},\\quad \\frac{\\alpha}{r}=${fmt(scale)}`,
        COLORS.fg,
        19,
      ),
    );

    /* W₀ — big frozen grey grid. */
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = W_VALS[i * MAXN + j] ?? 0;
        nodes.push(
          rect({
            id: `w-${i}-${j}`,
            kind: "rect",
            layer: "static",
            at: [W_CX - S / 2 + (j + 0.5) * cell, CY + S / 2 - (i + 0.5) * cell],
            width: cell * 0.92,
            height: cell * 0.92,
            style: { fill: COLORS.muted, opacity: 0.14 + 0.5 * Math.abs(v) },
          }),
        );
      }
    }
    nodes.push(
      rect({
        id: "w-frame",
        kind: "rect",
        at: [W_CX, CY],
        width: S + 0.14,
        height: S + 0.14,
        style: {
          stroke: freezeP > 0.05 ? COLORS.blue : COLORS.muted,
          width: 1.5 + 2 * freezeP * (0.6 + 0.4 * Math.sin(t * 5)),
          opacity: 0.45 + 0.55 * freezeP,
        },
      }),
      texC(
        "w-label",
        W_CX,
        CY - S / 2 - 0.42,
        `W_0\\ \\text{frozen}\\ ${d}\\times${d}`,
        COLORS.muted,
      ),
      textC("plus", -4.32, CY, "+", COLORS.fg, 26),
    );
    if (freezeP > 0.05) {
      nodes.push(textC("frozen-badge", W_CX, CY + S / 2 + 0.34, "❄ no gradients", COLORS.blue, 15));
    }

    /* B (d×r, tall & thin) and A (r×d, wide & thin) — the only trainables. */
    const bCellW = thin / rc;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < rc; k++) {
        const v = B_VALS[i * MAXR + k] ?? 0;
        const hot = trainP > 0.05 && k === sweep;
        nodes.push(
          rect({
            id: `b-${i}-${k}`,
            kind: "rect",
            at: [B_CX - thin / 2 + (k + 0.5) * bCellW, CY + S / 2 - (i + 0.5) * cell],
            width: Math.max(0.035, bCellW * 0.9),
            height: cell * 0.92,
            style: {
              fill: hot ? COLORS.yellow : COLORS.blue,
              opacity: (0.25 + 0.7 * Math.abs(v)) * (0.45 + 0.55 * Math.max(trainP, formP, 0.35)),
            },
          }),
        );
      }
    }
    const aCellH = thin / rc;
    for (let k = 0; k < rc; k++) {
      for (let j = 0; j < n; j++) {
        const v = A_VALS[k * MAXN + j] ?? 0;
        const hot = trainP > 0.05 && k === sweep;
        nodes.push(
          rect({
            id: `a-${k}-${j}`,
            kind: "rect",
            at: [A_CX - S / 2 + (j + 0.5) * cell, CY + thin / 2 - (k + 0.5) * aCellH],
            width: cell * 0.92,
            height: Math.max(0.035, aCellH * 0.9),
            style: {
              fill: hot ? COLORS.yellow : COLORS.purple,
              opacity: (0.25 + 0.7 * Math.abs(v)) * (0.45 + 0.55 * Math.max(trainP, formP, 0.35)),
            },
          }),
        );
      }
    }
    nodes.push(
      textC("times", B_CX + thin / 2 + 0.28, CY, "×", COLORS.fg, 22),
      texC("b-label", B_CX, CY - S / 2 - 0.42, `B\\ ${d}\\times${r}`, COLORS.blue),
      texC("a-label", A_CX, CY - S / 2 - 0.42, `A\\ ${r}\\times${d}`, COLORS.purple),
      texC(
        "ba-trainable",
        (B_CX + A_CX) / 2,
        CY + S / 2 + 0.34,
        "\\text{trainable}",
        COLORS.yellow,
        15,
      ),
      textC("equals", 0.28, CY, "=", COLORS.fg, 26),
    );

    /* Gradient particles streaming up into A and B while training. */
    if (trainP > 0.03) {
      const items: Particle[] = Array.from({ length: 26 }, (_, i) => {
        const u = (t * 0.55 + i / 26) % 1;
        const toB = i % 2 === 0;
        const tx = toB ? B_CX : A_CX - S / 2 + (((i * 37) % n) + 0.5) * cell;
        return {
          at: [tx + Math.sin(u * 9 + i) * 0.12, -2.5 + u * (CY - 0.2 + 2.5)] as const,
          radius: 3,
          color: toB ? COLORS.blue : COLORS.purple,
          opacity: trainP * Math.sin(u * Math.PI) * 0.9,
        };
      });
      nodes.push({ id: "grads", kind: "particles", items });
      nodes.push(
        texC(
          "loss",
          (B_CX + A_CX) / 2,
          -2.85,
          "\\nabla\\mathcal{L}\\ \\text{only into } A, B",
          COLORS.muted,
          15,
        ),
      );
    }

    /* ΔW = BA — true seeded low-rank product, revealed diagonally, then merged. */
    nodes.push(
      rect({
        id: "d-frame",
        kind: "rect",
        at: [D_CX, CY],
        width: S + 0.14,
        height: S + 0.14,
        style: {
          stroke: mergeP > 0.5 ? COLORS.green : COLORS.muted,
          width: 1.5 + 1.5 * mergeP,
          ...(formP < 0.05 ? { dash: [5, 5] } : {}),
          opacity: 0.8,
        },
      }),
    );
    if (formP < 0.05) nodes.push(textC("d-q", D_CX, CY, "ΔW = ?", COLORS.muted, 20));
    const intensity = Math.min(1.5, Math.max(0.18, scale / 2));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let sum = 0;
        for (let k = 0; k < rc; k++)
          sum += (B_VALS[i * MAXR + k] ?? 0) * (A_VALS[k * MAXN + j] ?? 0);
        const reveal = smooth(0, 1, formP * 1.6 - ((i + j) / (2 * n)) * 0.6);
        if (reveal <= 0.01) continue;
        nodes.push(
          rect({
            id: `d-${i}-${j}`,
            kind: "rect",
            at: [D_CX - S / 2 + (j + 0.5) * cell, CY + S / 2 - (i + 0.5) * cell],
            width: cell * 0.92,
            height: cell * 0.92,
            style: {
              fill: sum >= 0 ? COLORS.green : COLORS.red,
              opacity:
                reveal *
                Math.min(0.92, (0.12 + 0.55 * Math.abs(sum)) * intensity) *
                (1 - 0.45 * mergeP),
            },
          }),
        );
      }
    }
    if (mergeP > 0.03) {
      // Grey wash = ΔW absorbed into a single ordinary weight matrix.
      nodes.push(
        rect({
          id: "merged-wash",
          kind: "rect",
          at: [D_CX, CY],
          width: S,
          height: S,
          style: { fill: COLORS.muted, opacity: 0.22 * mergeP },
        }),
      );
    }
    nodes.push(
      texC(
        "d-label",
        D_CX,
        CY - S / 2 - 0.42,
        mergeP > 0.5 ? "W' = W_0 + \\frac{\\alpha}{r}BA\\ \\text{merged}" : "\\Delta W = BA",
        mergeP > 0.5 ? COLORS.green : COLORS.fg,
      ),
    );
    if (formP > 0.05 && mergeP < 0.95) {
      nodes.push(
        {
          id: "arrow-b-d",
          kind: "vector",
          from: [B_CX, CY + S / 2 + 0.62],
          to: [D_CX - 0.7, CY + S / 2 + 0.62],
          style: { stroke: COLORS.blue, width: 2, opacity: formP * (1 - mergeP) },
        },
        {
          id: "arrow-a-d",
          kind: "vector",
          from: [A_CX + 0.6, CY - S / 2 - 0.78],
          to: [D_CX - 0.5, CY - S / 2 - 0.78],
          style: { stroke: COLORS.purple, width: 2, opacity: formP * (1 - mergeP) },
        },
      );
    }

    /* Right panel: trainable-parameter collapse (log-scale bars). */
    const full = d * d;
    const lora = 2 * d * r;
    const pct = (100 * lora) / full;
    const logW = (v: number): number =>
      0.25 + 3.05 * ((Math.log10(v) - 2) / (Math.log10(4096 * 4096) - 2));
    const PX = 4.05;
    nodes.push(
      rect({
        id: "panel",
        kind: "rect",
        layer: "static",
        at: [5.92, 0.72],
        width: 3.76,
        height: 4.5,
        style: { stroke: COLORS.muted, width: 1, opacity: 0.5 },
      }),
      texLabel("panel-title", PX, 2.62, "\\text{trainable parameters}", COLORS.fg, 18),
      texLabel(
        "full-label",
        PX,
        2.18,
        `\\text{full FT } d^2 = ${fmtCount(full)}`,
        COLORS.muted,
        16,
      ),
      rect({
        id: "bar-full",
        kind: "rect",
        at: [PX + logW(full) / 2, 1.82],
        width: logW(full),
        height: 0.34,
        style: { fill: COLORS.muted, opacity: 0.75 },
      }),
      texLabel("lora-label", PX, 1.34, `\\text{LoRA } 2dr = ${fmtCount(lora)}`, COLORS.green, 16),
      rect({
        id: "bar-lora",
        kind: "rect",
        at: [PX + logW(lora) / 2, 0.98],
        width: logW(lora),
        height: 0.34,
        style: { fill: COLORS.green, opacity: 0.9 },
      }),
      texC("pct", 5.92, 0.28, `${fmt(pct)}\\ \\%\\ \\text{of full fine-tuning}`, COLORS.yellow, 19),
      texLabel(
        "alpha-note",
        PX,
        -0.42,
        `\\alpha=${fmt(alpha, 0)},\\ \\text{scale } \\alpha/r=${fmt(scale)}`,
        COLORS.muted,
        15,
      ),
      texLabel(
        "rank-note",
        PX,
        -0.82,
        `r/d = ${fmt((100 * r) / d)} \\%\\ \\text{(thickness } \\propto \\sqrt{r/d})`,
        COLORS.muted,
        15,
      ),
    );
    if (mergeP > 0.05) {
      nodes.push(
        {
          id: "clock",
          kind: "circle",
          center: [4.55, -1.55],
          radius: 0.3,
          style: { stroke: COLORS.green, width: 2.5, opacity: mergeP },
        },
        {
          id: "clock-hand",
          kind: "line",
          from: [4.55, -1.55],
          to: [4.55, -1.32],
          style: { stroke: COLORS.green, width: 2.5, opacity: mergeP },
        },
        texLabel(
          "latency",
          5.0,
          -1.48,
          "\\text{inference: } +0\\ \\text{latency}",
          COLORS.green,
          17,
        ),
      );
    }

    /* Phase caption along the bottom. */
    const caption =
      t < 2
        ? "\\text{1 · pretrained } W_0 \\text{ stays frozen — no optimizer state for it}"
        : t < 5.4
          ? "\\text{2 · only the thin } B \\text{ and } A \\text{ receive gradients}"
          : t < 7.8
            ? "\\text{3 · their product } \\Delta W = BA \\text{ is a rank-}r \\text{ update}"
            : "\\text{4 · merge } \\Delta W \\text{ into } W_0 \\text{ — one matrix, no extra latency}";
    nodes.push(
      texLabel("caption", -7.8, -3.55, caption, COLORS.yellow, 19),
      texLabel(
        "foot",
        -7.8,
        -4.12,
        "\\text{swap adapters per task · checkpoint is just } A, B \\text{ · } B \\text{ init } 0,\\ A \\text{ init Gaussian}",
        COLORS.muted,
        15,
      ),
    );

    return baseScene("paper-lora", "LoRA (Hu et al. 2021)", BOUNDS, DURATION, true, PARAMS, nodes);
  },
});
