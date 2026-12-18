import type { SceneNode, Style } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * Paper visualization (original): "FlashAttention: Fast and
 * Memory-Efficient Exact Attention with IO-Awareness" (Dao et al., 2022).
 * The N x N score matrix is tiled into blocks; a Q block lives in SRAM
 * while K/V blocks stream in from HBM, and online softmax (running max
 * m, running sum l, rescaled output accumulator) makes the result exact
 * without ever materializing S or P in HBM.
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 12;

const PARAMS = [
  {
    key: "seqLen",
    label: "Sequence length N (toy grid)",
    min: 8,
    max: 24,
    step: 4,
    default: 16,
    tex: "N",
  },
  {
    key: "blockSize",
    label: "Block size (rows/cols per tile)",
    min: 2,
    max: 8,
    step: 1,
    default: 4,
  },
  { key: "headDim", label: "Head dimension", min: 16, max: 128, step: 16, default: 64, tex: "d_k" },
] as const;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;

/** Deterministic pseudo score-block maximum for Q block i, K/V block j. */
const blockMax = (i: number, j: number): number =>
  1.7 * Math.sin(1.7 * i + 2.3 * j) + 0.9 * Math.cos(0.9 * j - 1.3 * i) + 0.4;

interface OnlineState {
  readonly m: number;
  readonly l: number;
  readonly rescale: number;
}

/**
 * Online-softmax state for one Q block after processing `upto` K/V
 * blocks (exclusive). Block sums are approximated as
 * Bc * exp(blockMax - 0.8 - m): scores sit below their block max.
 */
function onlineState(qBlock: number, upto: number, blockCols: number): OnlineState {
  let m = -Infinity;
  let l = 0;
  let rescale = 1;
  for (let j = 0; j < upto; j++) {
    const b = blockMax(qBlock, j);
    const mNew = Math.max(m, b);
    rescale = m === -Infinity ? 1 : Math.exp(m - mNew);
    l = l * rescale + blockCols * Math.exp(b - 0.8 - mNew);
    m = mNew;
  }
  return { m: m === -Infinity ? 0 : m, l, rescale };
}

/* Layout: matrix panel left, SRAM/HBM/IO panels right. */
const MAT = { x0: -7.25, yTop: 2.7, size: 4.2 };
const CHIP_X = [-1.55, 0.55, 2.65, 4.75, 6.7] as const; // Q, K/V, S, O, (S-cross)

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

const line = (
  id: string,
  from: readonly [number, number],
  to: readonly [number, number],
  style: Style,
): SceneNode => ({ id, kind: "line", from, to, style });

const fmtCount = (v: number): string =>
  v >= 1e6 ? `${fmt(v / 1e6)}M` : v >= 1e3 ? `${fmt(v / 1e3, 0)}k` : `${Math.round(v)}`;

export const paperFlashAttention = defineTemplate({
  id: "paper-flashattention",
  title: "FlashAttention (2022)",
  description:
    "IO-aware exact attention: Q/K/V tiling between HBM and SRAM, online softmax with running max/sum and output rescaling, S/P never materialized. Block-size, sequence-length and head-dim sliders.",
  params: PARAMS,
  duration: DURATION,
  loop: true,
  texLabels: (p) => [
    "\\mathrm{softmax}\\!\\left(\\frac{QK^{\\top}}{\\sqrt{d_k}}\\right)V\\quad\\text{exact, without materializing }S,P\\text{ in HBM}",
    "m^{\\mathrm{new}}=\\max(m^{\\mathrm{old}},\\ \\mathrm{rowmax}\\,S_{ij}),\\quad \\ell^{\\mathrm{new}}=e^{m^{\\mathrm{old}}-m^{\\mathrm{new}}}\\ell^{\\mathrm{old}}+\\mathrm{rowsum}\\,e^{S_{ij}-m^{\\mathrm{new}}}",
    `\\text{standard HBM traffic }\\Theta(Nd+N^2)\\ \\text{vs Flash }\\Theta(N^2d^2/M),\\quad N=${Math.round(num(p, "seqLen"))}\\ (\\text{toy grid})`,
  ],
  build: (p, t) => {
    const n = Math.round(num(p, "seqLen"));
    const block = Math.round(num(p, "blockSize"));
    const d = Math.round(num(p, "headDim"));
    const nQ = Math.ceil(n / block);
    const nKV = nQ;
    const totalSteps = nQ * nKV;

    // Step sequencing: outer Q block, inner K/V block; phases per step
    // load (0-.35) -> compute tile (.35-.7) -> online-softmax update (.7-1).
    const s = Math.min(totalSteps, (t / DURATION) * (totalSteps + 0.6));
    const step = Math.min(totalSteps - 1, Math.floor(s));
    const frac = s >= totalSteps ? 1 : s - step;
    const qi = Math.floor(step / nKV);
    const kj = step % nKV;
    const loadU = smooth(frac / 0.35);
    const computeU = smooth((frac - 0.35) / 0.35);
    const updateU = smooth((frac - 0.7) / 0.3);

    const before = onlineState(qi, kj, block);
    const after = onlineState(qi, kj + 1, block);
    const mShow = lerp(before.m, after.m, updateU);
    const lShow = lerp(before.l, after.l, updateU);
    const oProgress = (kj + updateU) / nKV;

    const cell = MAT.size / n;
    const tileRect = (bi: number, bj: number) => {
      const rows = Math.min(block, n - bi * block);
      const cols = Math.min(block, n - bj * block);
      return {
        cx: MAT.x0 + (bj * block + cols / 2) * cell,
        cy: MAT.yTop - (bi * block + rows / 2) * cell,
        w: cols * cell,
        h: rows * cell,
        rows,
        cols,
      };
    };
    const cur = tileRect(qi, kj);

    // IO model (illustrative): scale N x128 so asymptotics are visible;
    // SRAM holds Br = 32*block Q rows. Extra traffic beyond one QKV pass:
    // standard writes+reads S/P (~2N^2), Flash re-reads K/V per Q block.
    const nEff = n * 128;
    const brEff = block * 32;
    const stdTraffic = 2 * nEff * nEff;
    const flashTraffic = (nEff / brEff) * 2 * nEff * d;
    const trafficMax = Math.max(stdTraffic, flashTraffic);
    const barW = (v: number): number => 5.0 * Math.sqrt(v / trafficMax);
    const tileKB = ((2 * block * d + block * block) * 2) / 1024;

    const nodes = [
      texLabel(
        "title",
        -7.8,
        4.18,
        "\\text{FlashAttention: exact attention, IO-aware tiling}",
        COLORS.yellow,
        21,
      ),
      text("cite", 7.8, 4.18, "Dao et al., 2022", COLORS.muted, 13, "right"),
      texLabel(
        "subtitle",
        -7.8,
        3.6,
        `\\mathrm{softmax}\\!\\left(\\frac{QK^{\\top}}{\\sqrt{d_k}}\\right)V,\\quad N=${n},\\ d_k=${d},\\ \\text{block}=${block}\\times${block}`,
        COLORS.muted,
        15,
      ),

      /* ---- tiled score-matrix panel ---- */
      rect("panel-mat", [-5.15, 0.35], 5.1, 5.9, {
        fill: COLORS.blue,
        stroke: COLORS.muted,
        opacity: 0.06,
        width: 1,
      }),
      text("mat-title", -7.5, 3.05, "S = QKᵀ in tiles — never stored whole", COLORS.fg, 13, "left"),
      ...Array.from({ length: nQ }, (_, bi) =>
        Array.from({ length: nKV }, (_bj, bj) => {
          const tr = tileRect(bi, bj);
          const done = bi < qi || (bi === qi && bj < kj);
          const current = bi === qi && bj === kj;
          return rect(`tile-${bi}-${bj}`, [tr.cx, tr.cy], tr.w - 0.03, tr.h - 0.03, {
            fill: current ? COLORS.yellow : done ? COLORS.green : COLORS.blue,
            stroke: COLORS.muted,
            opacity: current ? 0.25 + 0.6 * computeU : done ? 0.4 : bi === qi ? 0.2 : 0.1,
            width: current ? 2 : 0.5,
          });
        }),
      ).flat(),
      // inner cells of the current tile reveal during the compute phase
      ...Array.from({ length: cur.rows }, (_, r) =>
        Array.from({ length: cur.cols }, (_c, c) => {
          const reveal = clamp01(computeU * (cur.rows + cur.cols) - (r + c));
          const score = 0.5 + 0.5 * Math.sin(2.1 * (qi * block + r) + 1.3 * (kj * block + c));
          return rect(
            `tile-cell-${r}-${c}`,
            [MAT.x0 + (kj * block + c + 0.5) * cell, MAT.yTop - (qi * block + r + 0.5) * cell],
            cell - 0.04,
            cell - 0.04,
            { fill: COLORS.yellow, opacity: reveal * (0.25 + 0.7 * score) },
          );
        }),
      ).flat(),
      rect("row-band", [MAT.x0 + MAT.size / 2, cur.cy], MAT.size + 0.12, cur.h + 0.1, {
        stroke: COLORS.blue,
        opacity: 0.55,
        width: 1.5,
      }),
      rect("col-band", [cur.cx, MAT.yTop - MAT.size / 2], cur.w + 0.1, MAT.size + 0.12, {
        stroke: COLORS.pink,
        opacity: 0.45,
        width: 1.5,
      }),
      text(
        "mat-axis",
        -7.5,
        -1.85,
        "rows = Q blocks · columns = K/V blocks",
        COLORS.muted,
        12,
        "left",
      ),
      texLabel(
        "mat-step",
        -7.5,
        -2.28,
        `\\text{block }(i,j)=(${qi},${kj})\\ \\text{of }${nQ}\\times${nKV},\\quad \\text{step }${step + 1}/${totalSteps}`,
        COLORS.green,
        13,
      ),

      /* ---- SRAM panel ---- */
      rect("panel-sram", [2.7, 2.15], 10.2, 2.3, {
        fill: COLORS.green,
        stroke: COLORS.green,
        opacity: 0.07,
        width: 1.5,
      }),
      text("sram-title", -2.15, 3.05, "SRAM — fast, small (on-chip)", COLORS.green, 14, "left"),
      text(
        "sram-footprint",
        7.55,
        3.05,
        `tile footprint ≈ ${fmt(tileKB, 1)} KB (fp16, toy scale)`,
        COLORS.muted,
        11,
        "right",
      ),
      // Q block: streams up from HBM at the start of each outer iteration
      rect("sram-q", [CHIP_X[0], kj === 0 ? lerp(-0.35, 2.2, loadU) : 2.2], 1.75, 1.1, {
        fill: COLORS.blue,
        stroke: COLORS.blue,
        opacity: 0.75,
        width: 1.5,
      }),
      text(
        "sram-q-label",
        CHIP_X[0],
        kj === 0 ? lerp(-0.35, 2.2, loadU) : 2.2,
        `Q_${qi}`,
        "#0f1115",
        15,
      ),
      // K/V blocks stream in every inner step
      rect("sram-k", [CHIP_X[1], lerp(-0.05, 2.52, loadU)], 1.75, 0.62, {
        fill: COLORS.pink,
        stroke: COLORS.pink,
        opacity: 0.35 + 0.5 * loadU,
        width: 1.5,
      }),
      text("sram-k-label", CHIP_X[1], lerp(-0.05, 2.52, loadU), `K_${kj}`, "#0f1115", 13),
      rect("sram-v", [CHIP_X[1], lerp(-0.75, 1.82, loadU)], 1.75, 0.62, {
        fill: COLORS.purple,
        stroke: COLORS.purple,
        opacity: 0.35 + 0.5 * loadU,
        width: 1.5,
      }),
      text("sram-v-label", CHIP_X[1], lerp(-0.75, 1.82, loadU), `V_${kj}`, "#0f1115", 13),
      // S/P tile exists only here
      rect("sram-s", [CHIP_X[2], 2.2], 1.75, 1.1, {
        fill: COLORS.yellow,
        stroke: COLORS.yellow,
        opacity: 0.15 + 0.65 * computeU,
        width: 1.5,
      }),
      text("sram-s-label", CHIP_X[2], 2.32, `S_${qi}${kj} → P_${qi}${kj}`, "#0f1115", 13),
      text("sram-s-note", CHIP_X[2], 1.98, "SRAM only", "#0f1115", 11),
      // output accumulator with rescaling
      rect("sram-o-frame", [CHIP_X[3], 2.2], 1.75, 1.1, {
        stroke: COLORS.green,
        opacity: 0.9,
        width: 1.5,
      }),
      rect(
        "sram-o",
        [CHIP_X[3], 1.65 + (1.1 * oProgress) / 2],
        1.75,
        Math.max(0.04, 1.1 * oProgress),
        {
          fill: COLORS.green,
          opacity: 0.55 + 0.35 * updateU,
        },
      ),
      text("sram-o-label", CHIP_X[3], 2.2, `O_${qi}`, COLORS.fg, 15),
      text("sram-o-note", CHIP_X[3], 1.88, `${Math.round(oProgress * 100)}%`, COLORS.muted, 11),
      line("arrow-qk", [CHIP_X[0] + 0.9, 2.2], [CHIP_X[1] - 0.9, 2.35], {
        stroke: COLORS.muted,
        width: 1.5,
        opacity: 0.4 + 0.6 * loadU,
      }),
      line("arrow-ks", [CHIP_X[1] + 0.9, 2.2], [CHIP_X[2] - 0.9, 2.2], {
        stroke: COLORS.muted,
        width: 1.5,
        opacity: 0.3 + 0.7 * computeU,
      }),
      line("arrow-so", [CHIP_X[2] + 0.9, 2.2], [CHIP_X[3] - 0.9, 2.2], {
        stroke: COLORS.muted,
        width: 1.5,
        opacity: 0.3 + 0.7 * updateU,
      }),
      texLabel(
        "online-state",
        5.85,
        2.55,
        `m=${fmt(mShow)},\\ \\ell=${fmt(lShow)}`,
        COLORS.yellow,
        14,
      ),
      texLabel(
        "online-rescale",
        5.85,
        2.08,
        `\\text{rescale }e^{m_{old}-m_{new}}=${fmt(after.rescale)}`,
        COLORS.muted,
        12,
      ),
      text(
        "phase",
        5.85,
        1.62,
        frac < 0.35 ? "① load K,V" : frac < 0.7 ? "② compute tile" : "③ rescale + accumulate O",
        COLORS.green,
        12,
        "left",
      ),
      texLabel(
        "online-formula",
        -2.15,
        1.28,
        "m^{new}=\\max(m^{old},\\mathrm{rowmax}\\,S_{ij}),\\quad \\ell^{new}=e^{m^{old}-m^{new}}\\ell^{old}+\\mathrm{rowsum}\\,e^{S_{ij}-m^{new}}",
        COLORS.muted,
        12,
      ),

      /* ---- HBM panel ---- */
      rect("panel-hbm", [2.7, -0.55], 10.2, 2.7, {
        fill: COLORS.orange,
        stroke: COLORS.orange,
        opacity: 0.06,
        width: 1.5,
      }),
      text("hbm-title", -2.15, 0.55, "HBM — large, slow (off-chip)", COLORS.orange, 14, "left"),
      ...(
        [
          ["Q", COLORS.blue, CHIP_X[0]],
          ["K", COLORS.pink, CHIP_X[1]],
          ["V", COLORS.purple, CHIP_X[2]],
          ["O", COLORS.green, CHIP_X[3]],
        ] as const
      ).flatMap(([name, color, cx]) => [
        rect(`hbm-${name}`, [cx, -0.35], 1.75, 1.2, {
          fill: color,
          stroke: color,
          opacity: 0.4,
          width: 1.5,
        }),
        text(`hbm-${name}-label`, cx, -0.22, name, COLORS.fg, 16),
        text(`hbm-${name}-dims`, cx, -0.58, `${n}×${d}`, COLORS.muted, 11),
      ]),
      // S/P crossed out: the whole point
      rect("hbm-s", [CHIP_X[4], -0.35], 1.75, 1.2, {
        fill: COLORS.red,
        stroke: COLORS.red,
        opacity: 0.18,
        width: 1.5,
      }),
      text("hbm-s-label", CHIP_X[4], -0.22, "S, P", COLORS.red, 15),
      text("hbm-s-note", CHIP_X[4], -0.58, "not stored", COLORS.red, 11),
      line("hbm-s-x1", [CHIP_X[4] - 0.8, -0.9], [CHIP_X[4] + 0.8, 0.2], {
        stroke: COLORS.red,
        width: 2.5,
        opacity: 0.9,
      }),
      line("hbm-s-x2", [CHIP_X[4] - 0.8, 0.2], [CHIP_X[4] + 0.8, -0.9], {
        stroke: COLORS.red,
        width: 2.5,
        opacity: 0.9,
      }),
      // vertical traffic arrows HBM <-> SRAM
      line("traffic-q", [CHIP_X[0] - 0.6, 0.3], [CHIP_X[0] - 0.6, 1.6], {
        stroke: COLORS.blue,
        width: 2,
        opacity: kj === 0 ? 0.25 + 0.75 * (1 - loadU) : 0.12,
      }),
      line("traffic-kv", [CHIP_X[1] + 0.6, 0.3], [CHIP_X[1] + 0.6, 1.6], {
        stroke: COLORS.pink,
        width: 2.5,
        opacity: 0.2 + 0.8 * (1 - loadU),
      }),
      line("traffic-o", [CHIP_X[3] + 0.6, 1.6], [CHIP_X[3] + 0.6, 0.3], {
        stroke: COLORS.green,
        width: 2.5,
        opacity: kj === nKV - 1 ? 0.2 + 0.8 * updateU : 0.12,
      }),
      text("traffic-q-label", CHIP_X[0] - 0.75, 0.95, "load Q_i once", COLORS.muted, 11, "right"),
      text("traffic-kv-label", CHIP_X[1] + 0.75, 0.95, "stream K_j, V_j", COLORS.muted, 11, "left"),
      text("traffic-o-label", CHIP_X[3] + 0.75, 0.95, "write O_i once", COLORS.muted, 11, "left"),
      text(
        "hbm-note",
        -2.15,
        -1.55,
        "K/V are re-read for each Q block — cheap vs. writing the N×N matrix.",
        COLORS.muted,
        12,
        "left",
      ),

      /* ---- IO accounting panel ---- */
      rect("panel-io", [2.7, -3.05], 10.2, 1.9, {
        fill: COLORS.fg,
        stroke: COLORS.muted,
        opacity: 0.05,
        width: 1,
      }),
      text(
        "io-title",
        -2.15,
        -2.38,
        `Extra HBM traffic beyond one QKV pass (IO model: N=${nEff}, Br=${brEff} rows in SRAM)`,
        COLORS.fg,
        12,
        "left",
      ),
      texLabel("io-std-label", -2.15, -2.88, "\\text{standard }\\Theta(N^2)", COLORS.red, 13),
      rect("io-std-bar", [0.2 + barW(stdTraffic) / 2, -2.88], barW(stdTraffic), 0.34, {
        fill: COLORS.red,
        opacity: 0.8,
      }),
      text(
        "io-std-val",
        0.35 + barW(stdTraffic),
        -2.88,
        `${fmtCount(stdTraffic)} elems`,
        COLORS.red,
        12,
        "left",
      ),
      texLabel("io-flash-label", -2.15, -3.48, "\\text{Flash }\\Theta(N^2d^2/M)", COLORS.green, 13),
      rect("io-flash-bar", [0.2 + barW(flashTraffic) / 2, -3.48], barW(flashTraffic), 0.34, {
        fill: COLORS.green,
        opacity: 0.8,
      }),
      text(
        "io-flash-val",
        0.35 + barW(flashTraffic),
        -3.48,
        `${fmtCount(flashTraffic)} elems (${fmt(stdTraffic / flashTraffic, 1)}× less)`,
        COLORS.green,
        12,
        "left",
      ),

      /* ---- bottom-left explanation ---- */
      text(
        "note-1",
        -7.8,
        -3.0,
        "Online softmax rescales the partial output whenever a",
        COLORS.muted,
        12.5,
        "left",
      ),
      text(
        "note-2",
        -7.8,
        -3.36,
        "bigger score arrives — exact result, one streaming pass.",
        COLORS.muted,
        12.5,
        "left",
      ),
      text(
        "note-3",
        -7.8,
        -3.86,
        "Bigger blocks (more SRAM) ⇒ fewer K/V re-reads.",
        COLORS.muted,
        12.5,
        "left",
      ),
      text(
        "note-4",
        -7.8,
        -4.2,
        "Original visualization; scores are illustrative.",
        COLORS.muted,
        11.5,
        "left",
      ),
    ];

    return baseScene(
      "paper-flashattention",
      "FlashAttention (2022)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      nodes,
    );
  },
});
