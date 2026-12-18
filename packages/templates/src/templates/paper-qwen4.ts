import type { SceneNode } from "@manimize/ir/frame";
import { clamp, clamp01, easeInOut } from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * Qwen4-35B-A3B (Dec 2026, arXiv:2612.17856 deployment analysis).
 * Sparse MoE: 256 experts, k active per token (default 8). Hybrid layers:
 * 3 of 4 are Gated DeltaNet (linear attention), 1 of 4 is Qwen Sparse
 * Attention. 1M-token context, n-gram embedding table, MTP head.
 * Pure (params, t) -> SceneIR; expert routing is a deterministic hash of
 * the token index, so the same frame always routes identically.
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 10;
const EXPERTS = 256;
const GRID_COLS = 16;
const CELL_W = 0.34;
const CELL_H = 0.27;
const GRID_LEFT = -6.9;
const GRID_TOP = 2.42; // center y of the top expert row
const ROUTER: readonly [number, number] = [-4.2, 2.86];
const TOKEN_PERIOD = 1.25; // seconds per token; 8 tokens per loop

const PARAMS = [
  {
    key: "k",
    label: "Active experts k",
    min: 1,
    max: 16,
    step: 1,
    default: 8,
    tex: "k",
  },
  {
    key: "contextLog",
    label: "Context (log2 tokens)",
    min: 10,
    max: 20,
    step: 1,
    default: 20,
    tex: "\\log_2 L_{\\text{ctx}}",
  },
  {
    key: "layers",
    label: "Layers shown",
    min: 4,
    max: 20,
    step: 4,
    default: 12,
    tex: "L_{\\text{layers}}",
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

const sstep = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/** Deterministic 32-bit integer hash -> [0, 1). Router scores per token. */
function hash01(a: number, b: number): number {
  let h = Math.imul(a + 1, 2654435761) ^ Math.imul(b + 7, 2246822519);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const expertCenter = (e: number): readonly [number, number] => [
  GRID_LEFT + CELL_W / 2 + (e % GRID_COLS) * CELL_W,
  GRID_TOP - Math.floor(e / GRID_COLS) * CELL_H,
];

/** 1024 -> "1K", 262144 -> "262K", 1048576 -> "1.05M". */
function fmtTokens(v: number): string {
  if (v >= 1e6) return `${fmt(v / 1e6, 2)}M`;
  if (v >= 1e4) return `${fmt(v / 1e3, 0)}K`;
  return `${fmt(v / 1e3, 1)}K`;
}

const LIT_COLORS = [
  COLORS.yellow,
  COLORS.green,
  COLORS.blue,
  COLORS.purple,
  COLORS.pink,
  COLORS.orange,
] as const;

export const paperQwen4 = defineTemplate({
  id: "paper-qwen4",
  title: "Qwen4-35B-A3B: sparse MoE + hybrid attention",
  description:
    "Qwen4-35B-A3B (arXiv:2612.17856): tokens route to k of 256 experts; layers repeat " +
    "3x Gated DeltaNet linear attention + 1x Qwen Sparse Attention; context grows to 1M tokens. " +
    "Plus n-gram embedding table and MTP head.",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => {
    const k = Math.round(num(p, "k"));
    const ctx = 2 ** num(p, "contextLog");
    return [
      "\\text{Qwen4-35B-A3B (arXiv:2612.17856)}",
      `k = ${k}\\ \\text{of}\\ ${EXPERTS}\\ \\text{experts active per token} \\approx ${fmt((k / EXPERTS) * 100, 1)}\\%`,
      "3\\times\\text{Gated DeltaNet (linear)} + 1\\times\\text{Qwen Sparse Attention}",
      `L_{\\text{ctx}} \\approx ${fmtTokens(ctx)}\\ \\text{tokens}`,
    ];
  },
  build: (p, t) => {
    const k = Math.round(num(p, "k"));
    const contextLog = num(p, "contextLog");
    const layers = Math.round(num(p, "layers"));

    /* ---- token stream + router ---- */
    const tokenIdx = 4 + Math.floor(t / TOKEN_PERIOD);
    const phase = (t % TOKEN_PERIOD) / TOKEN_PERIOD;
    // Token dwells at the router, then the stream shifts one slot left.
    const shift = sstep(0.7, 1, phase);
    const routeEnv = 0.3 + 0.7 * sstep(0, 0.15, phase) * (1 - sstep(0.85, 1, phase));

    const ranked = Array.from({ length: EXPERTS }, (_, e) => e)
      .sort((a, b) => hash01(b, tokenIdx) - hash01(a, tokenIdx))
      .slice(0, k);
    const rankOf = new Map(ranked.map((e, r) => [e, r] as const));
    const weight = (r: number): number => Math.exp(-r * 0.35);

    const routeLines: SceneNode[] = ranked.map((e, r) => ({
      id: `route-${e}`,
      kind: "line",
      from: ROUTER,
      to: expertCenter(e),
      style: {
        stroke: LIT_COLORS[r % LIT_COLORS.length] ?? COLORS.yellow,
        width: 1.2,
        opacity: routeEnv * (0.25 + 0.55 * weight(r)),
      },
    }));

    const expertNodes: SceneNode[] = Array.from({ length: EXPERTS }, (_, e): SceneNode => {
      const rank = rankOf.get(e);
      const at = expertCenter(e);
      if (rank === undefined) {
        return {
          id: `expert-${e}`,
          kind: "rect",
          at,
          width: CELL_W * 0.82,
          height: CELL_H * 0.78,
          style: { fill: "rgba(88,196,221,0.13)", stroke: "rgba(88,196,221,0.28)", width: 1 },
        };
      }
      const pulse = 0.85 + 0.15 * Math.sin(t * 6 + rank * 1.3);
      return {
        id: `expert-${e}`,
        kind: "rect",
        at,
        width: CELL_W * 0.9,
        height: CELL_H * 0.88,
        style: {
          fill: LIT_COLORS[rank % LIT_COLORS.length] ?? COLORS.yellow,
          stroke: COLORS.fg,
          width: 1,
          opacity: (0.45 + 0.55 * weight(rank)) * pulse * (0.6 + 0.4 * routeEnv),
        },
      };
    });

    const tokenNodes: SceneNode[] = [];
    for (let i = -3; i <= 4; i++) {
      const x = ROUTER[0] + i * 0.92 - shift * 0.92;
      const current = i === 0;
      const fade = clamp01((x + 7.95) / 0.7) * clamp01((-0.1 - x) / 0.7);
      tokenNodes.push(
        {
          id: `token-${i}`,
          kind: "rect",
          at: [x, 3.22],
          width: 0.54,
          height: 0.44,
          style: {
            fill: current ? "rgba(255,255,0,0.28)" : "rgba(232,234,240,0.07)",
            stroke: current ? COLORS.yellow : COLORS.muted,
            width: current ? 2 : 1,
            opacity: fade,
          },
        },
        text(
          `token-label-${i}`,
          x,
          3.22,
          `x${tokenIdx + i}`,
          current ? COLORS.yellow : COLORS.muted,
          12,
          "center",
        ),
      );
    }

    /* ---- hybrid layer stack (3 linear + 1 sparse, repeating) ---- */
    const slot = Math.min(0.85, 4.9 / layers);
    const stackBottom = 0.85 - (slot * layers) / 2;
    const stackTop = stackBottom + slot * layers;
    const sweep = Math.min(layers - 1, Math.floor(((t % 2.5) / 2.5) * layers));
    const layerNodes: SceneNode[] = [];
    for (let i = 0; i < layers; i++) {
      const sparse = i % 4 === 3;
      const y = stackBottom + slot * (i + 0.5);
      const active = i === sweep;
      layerNodes.push(
        {
          id: `layer-${i}`,
          kind: "rect",
          at: [3.55, y],
          width: 5.9,
          height: slot * 0.8,
          style: {
            fill: sparse ? "rgba(255,159,67,0.34)" : "rgba(88,196,221,0.26)",
            stroke: active ? COLORS.yellow : sparse ? COLORS.orange : COLORS.blue,
            width: active ? 2.5 : 1.2,
            opacity: active ? 1 : 0.78,
          },
        },
        text(
          `layer-label-${i}`,
          3.55,
          y,
          sparse ? "Qwen Sparse Attention" : "Gated DeltaNet · linear",
          COLORS.fg,
          clamp(slot * 34, 10, 15),
          "center",
        ),
      );
      if (sparse || i % 4 === 0) {
        layerNodes.push(
          text(
            `layer-tag-${i}`,
            6.68,
            y,
            sparse ? "QSA" : "ΔNet",
            sparse ? COLORS.orange : COLORS.blue,
            12,
          ),
        );
      }
    }

    /* ---- context bar: exponent grows 2^10 -> 2^contextLog (log scale) ---- */
    const grow = easeInOut(clamp01(t / 8));
    const expNow = 10 + (contextLog - 10) * grow;
    const tokensNow = 2 ** expNow;
    const barLeft = -7.6;
    const barW = 15.2;
    const fillW = barW * (expNow / 20);
    const targetX = barLeft + barW * (contextLog / 20);
    const tickNodes: SceneNode[] = [
      [10, "1K"],
      [13, "8K"],
      [16, "64K"],
      [20, "1M"],
    ].flatMap(([exp, label]): SceneNode[] => {
      const x = barLeft + barW * (Number(exp) / 20);
      return [
        {
          id: `ctx-tick-${exp}`,
          kind: "line",
          layer: "static",
          from: [x, -3.12],
          to: [x, -3.24],
          style: { stroke: COLORS.muted, width: 1 },
        },
        text(`ctx-tick-label-${exp}`, x, -3.42, String(label), COLORS.muted, 12, "center"),
      ];
    });

    /* ---- n-gram / MTP chips with cycling sub-segments ---- */
    const seg = Math.floor(t * 1.5) % 3;
    const chipSegs = (prefix: string, cx: number, active: number, color: string): SceneNode[] =>
      [0, 1, 2].map((i): SceneNode => ({
        id: `${prefix}-seg-${i}`,
        kind: "rect",
        at: [cx + (i - 1) * 0.72, -4.2],
        width: 0.6,
        height: 0.1,
        style: {
          fill: color,
          opacity: i === active ? 1 : 0.22,
        },
      }));

    return baseScene("paper-qwen4", "Qwen4-35B-A3B", BOUNDS, DURATION, true, PARAMS, [
      texLabel(
        "title",
        -7.8,
        4.18,
        "\\text{Qwen4-35B-A3B: sparse MoE + hybrid attention}",
        COLORS.fg,
        21,
      ),
      {
        id: "arxiv",
        kind: "tex",
        at: [7.8, 4.18],
        tex: "\\text{arXiv:2612.17856}",
        align: "right",
        style: { fill: COLORS.muted, fontSize: 14 },
      },
      text("stream-label", -7.8, 3.72, "token stream → router", COLORS.muted, 14),
      text(
        "stack-label",
        0.35,
        3.72,
        "layer stack: 3× linear + 1× sparse, repeating",
        COLORS.muted,
        14,
      ),
      {
        id: "divider",
        kind: "line",
        layer: "static",
        from: [-0.05, 3.55],
        to: [-0.05, -1.78],
        style: { stroke: COLORS.muted, width: 1, dash: [3, 6], opacity: 0.4 },
      },
      ...routeLines,
      ...expertNodes,
      texLabel("experts-label", -7.8, ROUTER[1], "\\text{256 experts}", COLORS.fg, 15),
      {
        id: "token-to-router",
        kind: "line",
        from: [ROUTER[0], 3.0],
        to: [ROUTER[0], ROUTER[1] + 0.14],
        style: { stroke: COLORS.yellow, width: 1.5, opacity: routeEnv },
      },
      {
        id: "router",
        kind: "circle",
        center: ROUTER,
        radius: 0.15,
        style: { fill: COLORS.yellow, stroke: COLORS.yellow, opacity: 0.55 + 0.45 * routeEnv },
      },
      text("router-label", ROUTER[0] + 0.26, ROUTER[1], "router", COLORS.muted, 13),
      ...tokenNodes,
      texLabel(
        "experts-caption",
        -7.8,
        -1.98,
        `k = ${k}/${EXPERTS}\\ \\text{experts lit} \\approx ${fmt((k / EXPERTS) * 100, 1)}\\%`,
        COLORS.yellow,
        15,
      ),
      /* layer stack */
      {
        id: "depth-arrow",
        kind: "vector",
        from: [0.28, stackBottom],
        to: [0.28, stackTop],
        style: { stroke: COLORS.muted, width: 1.5 },
      },
      text("depth-label", 0.05, stackTop + 0.24, "depth", COLORS.muted, 12),
      ...layerNodes,
      {
        id: "sweep-point",
        kind: "point",
        at: [0.6, stackBottom + slot * (sweep + 0.5)],
        radius: 4,
        style: { fill: COLORS.yellow },
      },
      texLabel(
        "stack-caption",
        0.35,
        -1.98,
        "\\text{linear: } O(L)\\ \\text{scan} \\cdot \\text{sparse: long-range}",
        COLORS.muted,
        14,
      ),
      /* context bar */
      texLabel("ctx-label", -7.8, -2.42, "\\text{context length (log scale)}", COLORS.fg, 16),
      {
        id: "ctx-value",
        kind: "tex",
        at: [7.8, -2.42],
        tex: `\\approx ${fmtTokens(tokensNow)}\\ \\text{tokens}`,
        align: "right",
        style: { fill: COLORS.blue, fontSize: 17 },
      },
      {
        id: "ctx-bar-bg",
        kind: "rect",
        layer: "static",
        at: [0, -2.92],
        width: barW,
        height: 0.4,
        style: { fill: "rgba(232,234,240,0.06)", stroke: COLORS.muted, width: 1 },
      },
      {
        id: "ctx-bar-fill",
        kind: "rect",
        at: [barLeft + fillW / 2, -2.92],
        width: Math.max(0.02, fillW),
        height: 0.4,
        style: { fill: COLORS.green, opacity: 0.75 },
      },
      {
        id: "ctx-target",
        kind: "line",
        from: [targetX, -2.62],
        to: [targetX, -3.22],
        style: { stroke: COLORS.yellow, width: 2, dash: [4, 3] },
      },
      ...tickNodes,
      /* chips */
      {
        id: "ngram-chip",
        kind: "rect",
        at: [-5.55, -3.95],
        width: 4.3,
        height: 0.66,
        style: { fill: "rgba(199,146,234,0.14)", stroke: COLORS.purple, width: 1.2 },
      },
      text("ngram-label", -5.55, -3.86, "n-gram embedding table", COLORS.fg, 15, "center"),
      ...chipSegs("ngram", -5.55, seg, COLORS.purple),
      {
        id: "mtp-chip",
        kind: "rect",
        at: [-0.55, -3.95],
        width: 5.3,
        height: 0.66,
        style: { fill: "rgba(255,126,182,0.12)", stroke: COLORS.pink, width: 1.2 },
      },
      text("mtp-label", -0.55, -3.86, "MTP head · multi-token prediction", COLORS.fg, 15, "center"),
      ...chipSegs("mtp", -0.55, (seg + 1) % 3, COLORS.pink),
      texLabel(
        "paper-caption",
        2.45,
        -3.95,
        "\\text{Dec 2026 deployment analysis}",
        COLORS.muted,
        14,
      ),
    ]);
  },
});
