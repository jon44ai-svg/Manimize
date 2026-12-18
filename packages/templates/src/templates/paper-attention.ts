import type { SceneNode, Style } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * Paper visualization (original): "Attention Is All You Need"
 * (Vaswani et al., 2017). Scaled dot-product attention over a toy
 * sentence: token embeddings + positional encoding -> Q/K/V, an
 * alpha_ij heatmap scanned key-by-key, three illustrative heads whose
 * patterns blend via slider, and the output as a weighted sum of values.
 * Embeddings / head biases are hand-chosen for legibility, not trained.
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 10;

const PARAMS = [
  {
    key: "temperature",
    label: "Temperature",
    min: 0.25,
    max: 3,
    step: 0.05,
    default: 1,
    tex: "\\tau",
  },
  {
    key: "headFocus",
    label: "Head blend (1→3)",
    min: 0,
    max: 2,
    step: 0.01,
    default: 0,
  },
  { key: "queryPos", label: "Query token", min: 0, max: 5, step: 1, default: 2 },
  {
    key: "peStrength",
    label: "Positional encoding strength",
    min: 0,
    max: 1.5,
    step: 0.05,
    default: 0.6,
  },
] as const;

const TOKENS = ["the", "cat", "sat", "on", "the", "mat"] as const;
const TOKEN_COLORS = [
  COLORS.muted,
  COLORS.orange,
  COLORS.blue,
  COLORS.pink,
  COLORS.muted,
  COLORS.green,
] as const;
const N = TOKENS.length;
const tokenColor = (j: number): string => TOKEN_COLORS[j] ?? COLORS.blue;
const D = 4; // toy head dimension d_k

/** Hand-chosen embeddings, dims ~ [animate, verb, place, function]. */
const EMBED: readonly (readonly number[])[] = [
  [0, 0, 0, 1],
  [1, 0.1, 0, 0],
  [0.2, 1, 0, 0],
  [0, 0, 0.3, 0.8],
  [0, 0, 0, 1],
  [0.1, 0, 1, 0.1],
];
/** W^Q rows: a verb queries animate/place, an animate queries verbs, … */
const WQ: readonly (readonly number[])[] = [
  [0, 1, 0, 0],
  [1, 0, 0.5, 0],
  [0, 0.5, 1, 0],
  [0, 0, 0, 0.3],
];
const WK: readonly (readonly number[])[] = [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 0.3],
];
const WV: readonly (readonly number[])[] = [
  [1, 0, 0, 0],
  [0, 0.8, 0, 0],
  [0, 0, 0.9, 0],
  [0, 0, 0, 0.4],
];
/** Embedding scale so logits are legible after the 1/sqrt(d_k) factor. */
const GAIN = 4;

const apply = (w: readonly (readonly number[])[], x: readonly number[]): number[] =>
  w.map((row) => row.reduce((s, wij, j) => s + wij * (x[j] ?? 0), 0));
const dot = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((s, ai, i) => s + ai * (b[i] ?? 0), 0);
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};

/** Sinusoidal positional encoding, d_model dims (paper §3.5). */
function positionalEncoding(pos: number, dims: number): number[] {
  return Array.from({ length: dims }, (_, k) => {
    const i = Math.floor(k / 2);
    const angle = pos / Math.pow(10000, (2 * i) / dims);
    return k % 2 === 0 ? Math.sin(angle) : Math.cos(angle);
  });
}

/**
 * Illustrative per-head logit biases: head 1 = content matching,
 * head 2 = previous-token, head 3 = local window. Real heads learn
 * such patterns; here they are imposed so the blend slider is legible.
 */
const headBias = (head: number, i: number, j: number): number =>
  head === 1 ? -1.6 * Math.abs(j - (i - 1)) : head === 2 ? -1.1 * Math.abs(i - j) : 0;

interface Attention {
  /** alpha[head][query][key], rows sum to 1. */
  readonly heads: readonly (readonly (readonly number[])[])[];
  /** Head-blended alpha[query][key]. */
  readonly alpha: readonly (readonly number[])[];
  readonly values: readonly (readonly number[])[];
}

function computeAttention(temperature: number, headFocus: number, peStrength: number): Attention {
  const x = EMBED.map((e, pos) => {
    const pe = positionalEncoding(pos, D);
    return e.map((v, k) => v + peStrength * 0.35 * (pe[k] ?? 0));
  });
  const q = x.map((xi) => apply(WQ, xi));
  const k = x.map((xi) => apply(WK, xi));
  const values = x.map((xi) => apply(WV, xi));
  const heads = [0, 1, 2].map((head) =>
    q.map((qi, i) => {
      const logits = k.map(
        (kj, j) =>
          (GAIN * dot(qi, kj)) / Math.sqrt(D) / temperature + headBias(head, i, j) / temperature,
      );
      const m = Math.max(...logits);
      const exps = logits.map((l) => Math.exp(l - m));
      const sum = exps.reduce((s, v) => s + v, 0);
      return exps.map((v) => v / sum);
    }),
  );
  const lo = Math.min(1, Math.floor(headFocus));
  const frac = headFocus - lo;
  const alpha = Array.from({ length: N }, (_, i) =>
    Array.from({ length: N }, (_j, j) => {
      const a = heads[lo]?.[i]?.[j] ?? 0;
      const b = heads[lo + 1]?.[i]?.[j] ?? a;
      return a * (1 - frac) + b * frac;
    }),
  );
  return { heads, alpha, values };
}

/* Layout (world units, bounds -8..8 x -4.5..4.5). */
const ROW_Y = (i: number): number => 2.55 - i * 0.72;
const COL_X = (j: number): number => -5.3 + j * 0.78;

const rect = (
  id: string,
  at: readonly [number, number],
  width: number,
  height: number,
  style: Style,
) => ({ id, kind: "rect" as const, at, width, height, style });

const text = (
  id: string,
  x: number,
  y: number,
  content: string,
  color: string = COLORS.fg,
  fontSize = 13,
  align: "left" | "center" | "right" = "center",
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text: content,
  align,
  style: { fill: color, fontSize },
});

export const paperAttention = defineTemplate({
  id: "paper-attention",
  title: "Attention Is All You Need (2017)",
  description:
    "Scaled dot-product attention: tokens + positional encoding -> Q/K/V, alpha heatmap scanned over keys, multi-head blend, output as weighted sum of values. Temperature, head, query and PE-strength sliders.",
  params: PARAMS,
  duration: DURATION,
  loop: true,
  texLabels: (p) => [
    "\\mathrm{Attention}(Q,K,V)=\\mathrm{softmax}\\!\\left(\\frac{QK^{\\top}}{\\sqrt{d_k}}\\right)V",
    `\\alpha_{ij}=\\frac{\\exp(q_i\\cdot k_j/(\\tau\\sqrt{d_k}))}{\\sum_{j'}\\exp(q_i\\cdot k_{j'}/(\\tau\\sqrt{d_k}))},\\quad \\tau=${fmt(num(p, "temperature"))}`,
    "PE_{(pos,2i)}=\\sin\\!\\left(pos/10000^{2i/d}\\right),\\quad PE_{(pos,2i+1)}=\\cos\\!\\left(pos/10000^{2i/d}\\right)",
  ],
  build: (p, t) => {
    const temperature = num(p, "temperature");
    const headFocus = num(p, "headFocus");
    const query = Math.round(num(p, "queryPos"));
    const peStrength = num(p, "peStrength");
    const { heads, alpha, values } = computeAttention(temperature, headFocus, peStrength);
    const row = alpha[query] ?? [];

    // Animation: a scan cursor walks the keys; contributions accumulate.
    const scan = Math.min(N + 0.6, (t / DURATION) * (N + 1.6));
    const cursor = Math.min(N - 1, Math.floor(scan));
    const reveal = Array.from({ length: N }, (_, j) => smooth(scan - j));
    const fadeIn = 0.35 + 0.65 * smooth(t / 0.6);
    const pulse = 0.5 + 0.5 * Math.sin((t / DURATION) * Math.PI * 4);

    const entropy = -row.reduce((s, a) => (a > 1e-9 ? s + a * Math.log2(a) : s), 0);
    const maxAlpha = Math.max(...row);
    const output = Array.from({ length: D }, (_, d) =>
      row.reduce((s, a, j) => s + a * (reveal[j] ?? 0) * (values[j]?.[d] ?? 0), 0),
    );
    const pe = positionalEncoding(query, 8);

    const nodes = [
      texLabel(
        "title",
        -7.8,
        4.18,
        "\\mathrm{Attention}(Q,K,V)=\\mathrm{softmax}\\!\\left(\\frac{QK^{\\top}}{\\sqrt{d_k}}\\right)V",
        COLORS.yellow,
        21,
      ),
      text(
        "cite",
        7.8,
        4.18,
        "Attention Is All You Need · Vaswani et al., 2017",
        COLORS.muted,
        13,
        "right",
      ),
      texLabel(
        "qkv",
        -7.8,
        3.6,
        `Q=XW^Q,\\ K=XW^K,\\ V=XW^V,\\quad X=\\text{embedding}+${fmt(peStrength)}\\cdot PE,\\quad \\tau=${fmt(temperature)}`,
        COLORS.muted,
        15,
      ),

      /* ---- heatmap panel ---- */
      rect("panel-heat", [-4.12, 0.45], 7.15, 5.7, {
        fill: COLORS.blue,
        stroke: COLORS.muted,
        opacity: 0.06,
        width: 1,
      }),
      text("heat-axis", -7.55, 3.08, "query ↓", COLORS.muted, 12, "left"),
      ...TOKENS.map((tok, j) => text(`key-label-${j}`, COL_X(j), 3.08, tok, tokenColor(j), 12)),
      // query token chips
      ...TOKENS.map((tok, i) =>
        rect(`token-${i}`, [-6.75, ROW_Y(i)], 1.7, 0.58, {
          fill: tokenColor(i),
          stroke: i === query ? COLORS.yellow : COLORS.muted,
          opacity: i === query ? 0.85 : 0.35,
          width: i === query ? 2.5 : 1,
        }),
      ),
      ...TOKENS.map((tok, i) =>
        text(`token-text-${i}`, -6.75, ROW_Y(i), tok, i === query ? "#0f1115" : COLORS.fg, 14),
      ),
      rect("query-ring", [-6.75, ROW_Y(query)], 1.82 + 0.08 * pulse, 0.7 + 0.06 * pulse, {
        stroke: COLORS.yellow,
        opacity: 0.35 + 0.4 * pulse,
        width: 1.5,
      }),
      // heatmap cells alpha_ij
      ...alpha.flatMap((alphaRow, i) =>
        alphaRow.map((a, j) => {
          const scanned = i === query ? 0.3 + 0.7 * (reveal[j] ?? 0) : 1;
          return rect(`cell-${i}-${j}`, [COL_X(j), ROW_Y(i)], 0.7, 0.64, {
            fill: COLORS.blue,
            stroke: COLORS.muted,
            opacity: fadeIn * scanned * Math.min(1, 0.05 + a * 1.5) * (i === query ? 1 : 0.55),
            width: 0.5,
          });
        }),
      ),
      ...alpha.flatMap((alphaRow, i) =>
        alphaRow.flatMap((a, j) =>
          a >= 0.04
            ? [
                text(
                  `cell-val-${i}-${j}`,
                  COL_X(j),
                  ROW_Y(i),
                  fmt(a),
                  a > 0.3 ? "#0f1115" : COLORS.fg,
                  11,
                ),
              ]
            : [],
        ),
      ),
      rect("row-outline", [(COL_X(0) + COL_X(N - 1)) / 2, ROW_Y(query)], N * 0.78 + 0.06, 0.72, {
        stroke: COLORS.yellow,
        opacity: 0.9,
        width: 2,
      }),
      rect("col-cursor", [COL_X(cursor), (ROW_Y(0) + ROW_Y(N - 1)) / 2], 0.76, N * 0.72 + 0.08, {
        stroke: COLORS.green,
        opacity: 0.75,
        width: 1.5,
      }),
      // key chips under the columns + flow lines from the selected row
      ...TOKENS.map((tok, j) =>
        rect(`key-chip-${j}`, [COL_X(j), -1.72], 0.7, 0.5, {
          fill: tokenColor(j),
          stroke: j === cursor ? COLORS.green : COLORS.muted,
          opacity: 0.25 + 0.65 * (reveal[j] ?? 0),
          width: j === cursor ? 2 : 1,
        }),
      ),
      ...TOKENS.map((tok, j) => text(`key-chip-text-${j}`, COL_X(j), -1.72, tok, COLORS.fg, 11)),
      ...row.map((a, j): SceneNode => ({
        id: `flow-${j}`,
        kind: "line",
        from: [COL_X(j), ROW_Y(query) - 0.36],
        to: [COL_X(j), -1.45],
        style: {
          stroke: tokenColor(j),
          width: 1 + 5 * a,
          opacity: (0.08 + 0.85 * a) * (reveal[j] ?? 0),
        },
      })),
      text(
        "heat-caption",
        -7.55,
        -2.18,
        "rows = queries · columns = keys · cell = α_ij (rows sum to 1)",
        COLORS.muted,
        12,
        "left",
      ),

      /* ---- multi-head panel ---- */
      rect("panel-heads", [4.32, 2.55], 6.95, 1.5, {
        fill: COLORS.purple,
        stroke: COLORS.muted,
        opacity: 0.06,
        width: 1,
      }),
      text(
        "heads-title",
        1.0,
        3.1,
        "Multi-head: h parallel patterns (selected query row)",
        COLORS.fg,
        13,
        "left",
      ),
      ...heads.flatMap((headAlpha, h) => {
        const y = 2.68 - h * 0.38;
        const blendW = Math.max(0, 1 - Math.abs(headFocus - h));
        return [
          text(
            `head-label-${h}`,
            1.0,
            y,
            `head ${h + 1}`,
            blendW > 0.5 ? COLORS.yellow : COLORS.muted,
            12,
            "left",
          ),
          ...(headAlpha[query] ?? []).map((a, j) =>
            rect(`head-${h}-cell-${j}`, [2.35 + j * 0.62, y], 0.56, 0.3, {
              fill: COLORS.purple,
              stroke: COLORS.muted,
              opacity: (0.05 + Math.min(1, a * 1.5)) * (0.35 + 0.65 * blendW),
              width: 0.5,
            }),
          ),
          text(`head-w-${h}`, 6.25, y, `w=${fmt(blendW)}`, COLORS.muted, 11, "left"),
        ];
      }),
      texLabel("concat", 6.85, 2.3, "\\mathrm{Concat}(\\cdot)W^O", COLORS.purple, 13),

      /* ---- output panel ---- */
      rect("panel-out", [4.32, 0.55], 6.95, 2.3, {
        fill: COLORS.green,
        stroke: COLORS.muted,
        opacity: 0.06,
        width: 1,
      }),
      texLabel(
        "out-formula",
        1.0,
        1.42,
        `\\mathrm{output}_{${query}}=\\sum_j \\alpha_{${query}j}\\, v_j\\quad\\text{(weighted sum of values)}`,
        COLORS.green,
        15,
      ),
      rect("contrib-frame", [4.3, 0.82], 6.4, 0.44, {
        stroke: COLORS.muted,
        opacity: 0.7,
        width: 1,
      }),
      ...row.flatMap((a, j) => {
        const start = row.slice(0, j).reduce((s, aj) => s + aj, 0);
        const w = a * (reveal[j] ?? 0) * 6.4;
        if (w <= 0.01) return [];
        const cx = 1.1 + start * 6.4 + w / 2;
        return [
          rect(`contrib-${j}`, [cx, 0.82], w, 0.42, {
            fill: tokenColor(j),
            opacity: 0.9,
          }),
          ...(w > 0.62
            ? [text(`contrib-label-${j}`, cx, 0.82, TOKENS[j] ?? "", "#0f1115", 11)]
            : []),
        ];
      }),
      // output vector bars (partial sum while the scan runs)
      ...output.map((v, d) => {
        const h = Math.max(0.03, Math.abs(v) * 0.6);
        return rect(`out-dim-${d}`, [1.5 + d * 0.8, -0.32 + (v >= 0 ? h / 2 : -h / 2)], 0.55, h, {
          fill: v >= 0 ? COLORS.blue : COLORS.red,
          opacity: 0.9,
        });
      }),
      {
        id: "out-baseline",
        kind: "line",
        from: [1.05, -0.32],
        to: [4.35, -0.32],
        style: { stroke: COLORS.muted, width: 1 },
      } as SceneNode,
      text("out-caption-1", 4.6, 0.02, "output vector builds as the", COLORS.muted, 12, "left"),
      text("out-caption-2", 4.6, -0.3, "scan visits each key", COLORS.muted, 12, "left"),

      /* ---- positional encoding panel ---- */
      rect("panel-pe", [4.32, -2.05], 6.95, 2.7, {
        fill: COLORS.orange,
        stroke: COLORS.muted,
        opacity: 0.06,
        width: 1,
      }),
      texLabel(
        "pe-formula",
        1.0,
        -0.95,
        "PE_{(pos,2i)}=\\sin\\!\\left(\\frac{pos}{10000^{2i/d}}\\right),\\ PE_{(pos,2i+1)}=\\cos\\!\\left(\\frac{pos}{10000^{2i/d}}\\right)",
        COLORS.orange,
        14,
      ),
      ...pe.map((v, k) => {
        const h = Math.max(0.03, Math.abs(v) * 0.72);
        return rect(`pe-dim-${k}`, [1.45 + k * 0.62, -2.5 + (v >= 0 ? h / 2 : -h / 2)], 0.44, h, {
          fill: k % 2 === 0 ? COLORS.orange : COLORS.pink,
          opacity: 0.35 + 0.65 * Math.min(1, peStrength),
        });
      }),
      {
        id: "pe-baseline",
        kind: "line",
        from: [1.05, -2.5],
        to: [6.15, -2.5],
        style: { stroke: COLORS.muted, width: 1 },
      } as SceneNode,
      ...pe.map((_, k) => text(`pe-label-${k}`, 1.45 + k * 0.62, -3.18, `${k}`, COLORS.muted, 10)),
      text("pe-pos", 6.35, -1.85, `pos = ${query}`, COLORS.fg, 13, "left"),
      text("pe-note-1", 6.35, -2.2, "order enters", COLORS.muted, 11, "left"),
      text("pe-note-2", 6.35, -2.48, "only via PE", COLORS.muted, 11, "left"),

      /* ---- footnotes / readouts ---- */
      text(
        "note-1",
        -7.8,
        -2.9,
        "No recurrence, no convolution: every token attends to every",
        COLORS.muted,
        13,
        "left",
      ),
      text(
        "note-2",
        -7.8,
        -3.28,
        "other token in parallel (one matrix multiply).",
        COLORS.muted,
        13,
        "left",
      ),
      text(
        "note-3",
        -7.8,
        -3.78,
        "1/√d_k keeps softmax gradients healthy; τ sharpens / flattens.",
        COLORS.muted,
        13,
        "left",
      ),
      text(
        "note-4",
        -7.8,
        -4.14,
        "Illustrative embeddings & head biases — original visualization.",
        COLORS.muted,
        12,
        "left",
      ),
      texLabel(
        "entropy",
        1.0,
        -3.85,
        `H(\\alpha_{${query}\\cdot})=${fmt(entropy)}\\ \\mathrm{bits},\\quad \\max_j\\alpha_{${query}j}=${fmt(maxAlpha)}`,
        COLORS.muted,
        14,
      ),
      text("scan-state", 7.8, -3.85, `scanning key ${cursor + 1}/${N}`, COLORS.green, 12, "right"),
    ];

    return baseScene(
      "paper-attention",
      "Attention Is All You Need (2017)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      nodes,
    );
  },
});
