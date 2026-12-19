/* oxlint-disable max-lines -- stream E owns exactly one file per paper and
   must hold 10 concept templates in it; splitting is the integrator's call
   (cf. the max-lines overrides for templates/paper-*.ts in .oxlintrc.json). */
import type { SceneNode } from "@manimize/ir/frame";
import { COLORS, fmt, texLabel } from "../shared.js";
import { num } from "../types.js";
import {
  conceptFactory,
  curve,
  dot,
  hash01,
  heading,
  lerp,
  plot,
  rect,
  reveal,
  seg,
  slider,
  text,
  type ConceptViz,
} from "./riemann.js";

/**
 * Concept visualizations mined from Yadav, Kumar & Zhao 2026
 * (arXiv:2612.17856), "Qwen4-35B-A3B on One H100": a deployment study of
 * the hybrid Gated-DeltaNet / Qwen-Sparse-Attention MoE model on a single
 * H100 NVL (94 GB, 400 W cap). Numbers below are the paper's measured /
 * analytic values (cited per concept); curves between measured endpoints
 * are schematic interpolations and say so. Mining notes:
 * docs/concepts/riemann-qwen.md. Original scenes only, deterministic.
 */

const CAPTION =
  "Yadav et al. 2026 (arXiv:2612.17856): measured on one H100 NVL; curves between measured points are schematic.";
const concept = conceptFactory(
  "qwen4-35b-a3b",
  "2612.17856",
  "concept-qwen",
  CAPTION,
  "\\text{one H100 NVL, measured (Yadav et al. 2026)}",
  COLORS.muted,
);

/** 16 n-gram rows per token streaming host->GPU over PCIe. */
function pcieRows(t: number, f: number, u: number): SceneNode[] {
  return Array.from({ length: 16 }, (_, i) => {
    const phase = (t * 0.55 + i / 16) % 1;
    return dot(
      `row-${i}`,
      [lerp(-6.5, -1.5, phase), lerp(-0.55, 1.62, phase)],
      COLORS.yellow,
      3.5,
      u * (1 - f) * (1 - phase * 0.5),
    );
  });
}

/** GPU/host memory bars for the n-gram placement concept. */
function memoryBars(f: number): SceneNode[] {
  // GPU bar: 94 GB across x in [-7.4, 7.4]; segments weights/table/pool/rest.
  const gx = (gb: number) => -7.4 + (gb / 94) * 14.8;
  const weights = 39.7 + 20.5 * f;
  const pool = lerp(49.9, 30.9, f) * 1.074; // GiB -> GB approx for the bar
  const segBar = (id: string, from: number, to: number, y: number, color: string) =>
    rect(id, (gx(from) + gx(to)) / 2, y, Math.max(0.05, gx(to) - gx(from)), 1.05, color, 0.8);
  const nodes: SceneNode[] = [
    heading("\\text{Where the bytes live: GPU vs host}"),
    text("gpu-l", -7.4, 3.15, "H100 NVL GPU — 94 GB", COLORS.fg, 15),
    segBar("w", 0, weights, 2.3, COLORS.blue),
    segBar("pool", weights, Math.min(94, weights + pool), 2.3, COLORS.green),
    segBar("rest", Math.min(94, weights + pool), 94, 2.3, COLORS.muted),
    text(
      "w-l",
      (gx(0) + gx(weights)) / 2,
      2.3,
      `weights ${fmt(weights, 1)} GB`,
      COLORS.fg,
      14,
      "center",
    ),
    text(
      "pool-l",
      (gx(weights) + gx(Math.min(94, weights + pool))) / 2,
      2.3,
      `KV/state pool ${fmt(lerp(49.9, 30.9, f), 1)} GiB`,
      COLORS.fg,
      14,
      "center",
    ),
    text("host-l", -7.4, 1.15, "Host RAM (pinned)", COLORS.fg, 15),
    rect(
      "table-host",
      (gx(0) + gx(20.5 * (1 - f))) / 2,
      0.3,
      Math.max(0.05, gx(20.5 * (1 - f)) - gx(0)),
      1.05,
      COLORS.orange,
      0.85,
    ),
    text(
      "table-l",
      gx(10.25 * (1 - f)),
      0.3,
      f < 0.95 ? `n-gram table ${fmt(20.5 * (1 - f), 1)} GB` : "table moved to GPU",
      COLORS.fg,
      14,
      "center",
    ),
  ];
  return nodes;
}
/* 1 — Host-resident n-gram table frees the GPU for KV/state pool. */
const hostNgram = concept({
  slug: "host-ngram-table",
  title: "20.5 GB n-gram table lives on the host",
  concept: "Host-offloaded n-gram embedding table",
  explanation:
    "Only 39.7 GB of the 60.2 GB FP8 checkpoint sits on the GPU; the 20.5 GB n-gram table (16 rows read per token) stays in pinned host memory at no measurable cost, leaving a 49.9 GiB KV/state pool.",
  citation: "Abstract; §2, p.2; §5.1 Table 1, p.6; ablation §5.5, p.9",
  params: [slider("onGpu", "Table fraction on GPU", 0, 1, 0.05, 0, "f_{\\mathrm{GPU}}")],
  tex: (p) => {
    const f = num(p, "onGpu");
    return [
      `\\text{GPU weights}=39.7+20.5\\cdot${fmt(f)}\\ \\mathrm{GB},\\quad \\text{pool}\\approx${fmt(lerp(49.9, 30.9, f), 1)}\\ \\mathrm{GiB}`,
      "\\text{16 rows/token over PCIe: host placement costs } \\approx 0",
    ];
  },
  build: (p, t) => [
    ...memoryBars(num(p, "onGpu")),
    ...pcieRows(t, num(p, "onGpu"), reveal(t, 0.2, 4)),
    text("rows-l", -6.5, -1.35, "16 rows / token gathered over PCIe", COLORS.yellow, 14),
    text(
      "note",
      -7.4,
      -2.5,
      "slide f→1: pool shrinks 49.9→30.9 GiB, throughput unchanged (±few %)",
      COLORS.muted,
      14,
    ),
  ],
});

/* 2 — Fixed recurrent state vs per-token KV: the crossover length. */
const stateVsKv = concept({
  slug: "state-vs-kv-crossover",
  title: "Fixed 60 MiB state vs 5.9 KiB/token KV",
  concept: "Two-part per-sequence memory and its crossover",
  explanation:
    "Each sequence pays a fixed 60 MiB FP32 Gated-DeltaNet state plus only ~5.9 KiB/token of QSA KV (NVFP4): short requests are state-bound, long ones KV-bound, crossing near 10K tokens.",
  citation: "§2, p.2; §5.1, p.6 (5.9 MiB/1K tokens NVFP4, 20.3 BF16)",
  params: [slider("ctxLog", "Context (log2 tokens)", 8, 18, 0.25, 14, "\\log_2 L")],
  tex: (p) => {
    const ctx = 2 ** num(p, "ctxLog");
    const kvMiB = (ctx * 5.9) / 1024;
    return [
      `L=${fmt(ctx / 1024, 1)}\\mathrm{K}:\\ \\text{state}=60\\ \\mathrm{MiB},\\ \\text{KV}\\approx${fmt(kvMiB, 1)}\\ \\mathrm{MiB}`,
      "\\text{crossover } L^*\\approx 60\\cdot1024/5.9\\approx10.4\\mathrm{K\\ tokens}",
    ];
  },
  build: (p, t) => {
    const ctxLog = num(p, "ctxLog");
    const u = reveal(t);
    const mx = (l: number) => -7 + ((l - 8) / 10) * 14;
    const my = (mib: number) => -3 + (Math.log2(Math.max(1, mib)) / 11) * 6.4;
    const kv = (l: number) => (2 ** l * 5.9) / 1024;
    const cross = Math.log2((60 * 1024) / 5.9);
    return [
      heading("\\text{Per-sequence memory: flat state, growing KV}"),
      plot(
        "state",
        curve(() => 60, 8, 18, 40, mx, my, u),
        COLORS.purple,
        3,
      ),
      plot("kv", curve(kv, 8, 18, 60, mx, my, u), COLORS.green, 3),
      seg("cross", [mx(cross), my(1)], [mx(cross), my(60)], COLORS.yellow, 1.8),
      dot("cross-dot", [mx(cross), my(60)], COLORS.yellow, 6),
      texLabel(
        "state-l",
        -6.8,
        my(60) + 0.4,
        "\\text{GDN state } 60\\ \\mathrm{MiB\\ (fixed)}",
        COLORS.purple,
        15,
      ),
      texLabel(
        "kv-l",
        3.2,
        my(kv(17.4)) + 0.35,
        "\\text{QSA KV } 5.9\\ \\mathrm{KiB/token}",
        COLORS.green,
        15,
      ),
      texLabel("cross-l", mx(cross) + 0.25, my(3), "L^*\\approx10.4\\mathrm{K}", COLORS.yellow, 15),
      seg(
        "marker",
        [mx(ctxLog), my(1)],
        [mx(ctxLog), my(Math.max(60, kv(ctxLog)))],
        COLORS.orange,
        2,
      ),
      dot("marker-dot", [mx(ctxLog), my(kv(ctxLog))], COLORS.orange, 5),
      text(
        "verdict",
        -7.4,
        -3.75,
        ctxLog < cross
          ? "here: state-bound — many short requests fill memory first"
          : "here: KV-bound — long contexts are cheap per token",
        COLORS.muted,
        14,
      ),
    ];
  },
});

/* 3 — QSA indexer: at most 512 blocks (2,048 tokens) read per query. */
const qsaIndexer = concept({
  slug: "qsa-indexer-selection",
  title: "QSA indexer reads ≤2,048 tokens/query",
  concept: "Block-sparse attention selection by a lightweight indexer",
  explanation:
    "In the 10 QSA layers an MQA indexer scores 4-token blocks and selects up to 512 blocks (2,048 tokens) per query, so attention reads stay bounded however long the context grows.",
  citation: "§2, p.2; consequence §5.5, p.9 and §5.6, p.10",
  params: [slider("ctxLog", "Context (log2 tokens)", 12, 20, 0.5, 18, "\\log_2 L")],
  tex: (p) => {
    const ctx = 2 ** num(p, "ctxLog");
    const read = Math.min(2048, ctx);
    return [
      `L=${fmt(ctx / 1024, 0)}\\mathrm{K}:\\ \\text{read}\\le512\\ \\text{blocks}\\times4=${fmt(read, 0)}\\ \\text{tokens}\\ (${fmt((read / ctx) * 100, 2)}\\%)`,
      "\\text{indexer: MQA, 4 query heads, keys averaged over blocks of 4}",
    ];
  },
  build: (p, t) => {
    const ctx = 2 ** num(p, "ctxLog");
    const u = reveal(t, 0.2, 4.5);
    const cols = 32;
    const rows = 8;
    const total = cols * rows;
    const frac = Math.min(1, 2048 / ctx);
    const litCount = Math.max(2, Math.round(frac * total));
    const ranked = Array.from({ length: total }, (_, i) => i).sort(
      (a, b) => hash01(b, 5) - hash01(a, 5),
    );
    const lit = new Set(ranked.slice(0, litCount));
    const nodes: SceneNode[] = [
      heading("\\text{QSA: indexer picks blocks, query reads only those}"),
      dot("query", [0, 3.35], COLORS.yellow, 8),
      text("query-l", 0.35, 3.35, "query", COLORS.yellow, 14),
    ];
    for (let i = 0; i < total; i++) {
      const x = -7.3 + (i % cols) * 0.47;
      const y = 2.3 - Math.floor(i / cols) * 0.62;
      const on = lit.has(i) && u * total > i;
      nodes.push(
        rect(`blk-${i}`, x, y, 0.4, 0.52, on ? COLORS.green : COLORS.blue, on ? 0.9 : 0.16),
      );
      if (on && i % 7 === 0)
        nodes.push(seg(`sel-${i}`, [0, 3.25], [x, y + 0.3], COLORS.green, 1, 0.45));
    }
    nodes.push(
      text(
        "note",
        -7.4,
        -3.1,
        `context ${fmt(ctx / 1024, 0)}K tokens → read fraction ${fmt(frac * 100, 2)}% (grid schematic)`,
        COLORS.muted,
        14,
      ),
      text(
        "note2",
        -7.4,
        -3.65,
        "bounded reads ⇒ decode speed flat in context length (§5.6)",
        COLORS.muted,
        14,
      ),
    );
    return nodes;
  },
});

/* 4 — MTP draft depth: 2 draft tokens match/beat the default 3. */
const MTP_DEPTH = {
  c1: [233, 332, 356, 355],
  c64: [3293, 3969, 4103, 4050],
} as const;
const mtpDepth = concept({
  slug: "mtp-draft-depth",
  title: "MTP depth: 2 drafts ≥ default 3",
  concept: "Speculative draft depth vs accepted length",
  explanation:
    "On vLLM/W-chat, two MTP draft tokens match or beat the recipe's three at every concurrency (356 vs 355 tok/s single-user; 4,103 vs 4,050 at c=64): the third draft buys nothing on this GPU.",
  citation: "§5.5 + Table 4, pp.9–10; Figure 2, p.10",
  params: [slider("depth", "Draft tokens", 0, 3, 1, 2, "d")],
  tex: (p) => {
    const d = Math.round(num(p, "depth"));
    return [
      `d=${d}:\\ c{=}1:\\ ${MTP_DEPTH.c1[d]}\\ \\text{tok/s},\\quad c{=}64:\\ ${MTP_DEPTH.c64[d]}\\ \\text{tok/s (W-chat, vLLM)}`,
      "\\text{2} \\ge \\text{3 in all 9 cells measured; acceptance grows, throughput does not}",
    ];
  },
  build: (p, t) => {
    const depth = Math.round(num(p, "depth"));
    const u = reveal(t, 0.2, 4);
    const nodes: SceneNode[] = [
      heading("\\text{MTP draft depth vs throughput (W-chat, vLLM)}"),
      seg("axis", [-7.2, -2.9], [7.2, -2.9], COLORS.muted, 1),
    ];
    for (let d = 0; d <= 3; d++) {
      const x = -5.4 + d * 3.6;
      const h1 = ((MTP_DEPTH.c1[d] ?? 0) / 4200) * 5.6 * u;
      const h64 = ((MTP_DEPTH.c64[d] ?? 0) / 4200) * 5.6 * u;
      const hot = d === depth;
      nodes.push(
        rect(
          `c1-${d}`,
          x - 0.55,
          -2.9 + h1 / 2,
          0.95,
          Math.max(0.03, h1),
          COLORS.blue,
          hot ? 0.95 : 0.45,
        ),
        rect(
          `c64-${d}`,
          x + 0.55,
          -2.9 + h64 / 2,
          0.95,
          Math.max(0.03, h64),
          COLORS.orange,
          hot ? 0.95 : 0.45,
        ),
        text(`d-${d}`, x, -3.35, `d=${d}`, hot ? COLORS.yellow : COLORS.muted, 14, "center"),
        text(
          `v1-${d}`,
          x - 0.55,
          -2.9 + h1 + 0.28,
          `${MTP_DEPTH.c1[d]}`,
          COLORS.blue,
          12.5,
          "center",
        ),
        text(
          `v64-${d}`,
          x + 0.55,
          -2.9 + h64 + 0.28,
          `${MTP_DEPTH.c64[d]}`,
          COLORS.orange,
          12.5,
          "center",
        ),
      );
    }
    nodes.push(
      text("leg1", -7.4, 3.3, "blue: c=1 tok/s", COLORS.blue, 14),
      text("leg2", -4.6, 3.3, "orange: c=64 tok/s", COLORS.orange, 14),
      text("note", 0.8, 3.3, "peak at d=2, not the default d=3", COLORS.yellow, 14),
    );
    return nodes;
  },
});

/* 5 — MTP sign flip under load, workload-dependent. */
const mtpLoadFlip = concept({
  slug: "mtp-load-flip",
  title: "MTP helps alone, can hurt saturated",
  concept: "Speculative decoding payoff flips with load and workload",
  explanation:
    "MTP raises single-user speed 15–88% on three engines, but at c=64 on fixed-length traffic it lowers vLLM throughput 15% (rejected drafts are wasted work) while still adding 23% on conversational traffic.",
  citation: "§5.4 + Table 3, pp.8–9",
  params: [slider("concLog", "Concurrency (log2)", 0, 6, 0.25, 3, "\\log_2 c")],
  tex: (p) => {
    const c = 2 ** num(p, "concLog");
    return [
      `c=${fmt(c, 0)}:\\ \\text{fixed }1024/256\\ +22\\%\\to-15\\%,\\quad \\text{W-chat}\\ +52\\%\\to+23\\%\\ (c:1\\to64)`,
      "\\text{acceptance: } 2.36\\ \\text{tok/step (chat) vs } 1.88\\ \\text{(fixed), vLLM}",
    ];
  },
  build: (p, t) => {
    const concLog = num(p, "concLog");
    const u = reveal(t);
    const mx = (l: number) => -7 + (l / 6) * 14;
    const my = (pct: number) => -0.6 + pct * 0.052;
    const fixed = (l: number) => lerp(22, -15, l / 6);
    const chat = (l: number) => lerp(52, 23, l / 6);
    return [
      heading("\\text{MTP effect vs concurrency (vLLM, \\% throughput)}"),
      seg("zero", [mx(0), my(0)], [mx(6), my(0)], COLORS.muted, 1.5),
      plot("fixed", curve(fixed, 0, 6, 60, mx, my, u), COLORS.red, 3),
      plot("chat", curve(chat, 0, 6, 60, mx, my, u), COLORS.green, 3),
      dot("f1", [mx(0), my(22)], COLORS.red, 6),
      dot("f64", [mx(6), my(-15)], COLORS.red, 6),
      dot("c1", [mx(0), my(52)], COLORS.green, 6),
      dot("c64", [mx(6), my(23)], COLORS.green, 6),
      texLabel("chat-l", -6.8, my(52) + 0.4, "\\text{W-chat: } +52\\%\\to+23\\%", COLORS.green, 15),
      texLabel(
        "fixed-l",
        2.4,
        my(-15) - 0.62,
        "\\text{fixed 1024/256: } +22\\%\\to-15\\%",
        COLORS.red,
        15,
      ),
      seg("marker", [mx(concLog), my(-22)], [mx(concLog), my(58)], COLORS.orange, 2),
      dot("mf", [mx(concLog), my(fixed(concLog))], COLORS.orange, 5),
      dot("mc", [mx(concLog), my(chat(concLog))], COLORS.orange, 5),
      text(
        "note",
        -7.4,
        -3.75,
        "endpoints measured (Table 3); between = schematic. Saturated ⇒ measure MTP on your traffic",
        COLORS.muted,
        13.5,
      ),
    ];
  },
});

/* 6 — KV precision: capacity choice, not a decode-speed choice. */
const KV_PRECISION = [
  { name: "NVFP4", tokensM: 3.01, kibPerTok: 5.9, prefill: "−5…−9% vs FP8" },
  { name: "FP8", tokensM: 2.11, kibPerTok: 10.3, prefill: "fastest prefill" },
  { name: "BF16", tokensM: 1.41, kibPerTok: 20.3, prefill: "≈FP8 prefill" },
] as const;
const kvPrecision = concept({
  slug: "kv-precision-capacity",
  title: "KV precision buys capacity, not speed",
  concept: "NVFP4/FP8/BF16 KV cache: capacity vs throughput tradeoff",
  explanation:
    "Decode throughput barely moves with KV precision (only 10 QSA layers cache, ≤2,048 tokens read), but the same 49.9 GiB pool holds 3.01M tokens in NVFP4 vs 1.41M in BF16; NVFP4 prefill is 5–9% slower.",
  citation: "§5.5, p.9; pool sizes Table 2, p.7; prefill §5.6, p.10",
  params: [slider("prec", "Precision (0=NVFP4,1=FP8,2=BF16)", 0, 2, 1, 0, "p")],
  tex: (p) => {
    const row = KV_PRECISION[Math.round(num(p, "prec"))] ?? KV_PRECISION[0];
    return [
      `\\text{${row.name} KV}:\\ ${fmt(row.tokensM)}\\mathrm{M\\ tokens\\ in\\ pool},\\ ${fmt(row.kibPerTok, 1)}\\ \\mathrm{KiB/token}`,
      "\\text{decode } \\Delta\\approx0\\%;\\ \\text{prefill: NVFP4 slowest by } 5\\text{–}9\\%",
    ];
  },
  build: (p, t) => {
    const prec = Math.round(num(p, "prec"));
    const u = reveal(t, 0.2, 4);
    const nodes: SceneNode[] = [
      heading("\\text{KV precision: same pool, different capacity}"),
      seg("axis", [-7.2, -2.9], [7.2, -2.9], COLORS.muted, 1),
    ];
    KV_PRECISION.forEach((row, i) => {
      const x = -4.8 + i * 4.8;
      const h = (row.tokensM / 3.4) * 5.4 * u;
      const hot = i === prec;
      nodes.push(
        rect(
          `bar-${i}`,
          x,
          -2.9 + h / 2,
          2.5,
          Math.max(0.03, h),
          [COLORS.green, COLORS.blue, COLORS.purple][i] ?? COLORS.fg,
          hot ? 0.95 : 0.45,
        ),
        text(`name-${i}`, x, -3.4, row.name, hot ? COLORS.yellow : COLORS.muted, 15, "center"),
        text(`tok-${i}`, x, -2.9 + h + 0.32, `${fmt(row.tokensM)}M tok`, COLORS.fg, 14, "center"),
        text(
          `kib-${i}`,
          x,
          -2.9 + h + 0.72,
          `${fmt(row.kibPerTok, 1)} KiB/tok`,
          COLORS.muted,
          12.5,
          "center",
        ),
      );
    });
    const row = KV_PRECISION[prec] ?? KV_PRECISION[0];
    nodes.push(
      text(
        "note",
        0,
        3.35,
        `${row.name}: ${row.prefill}; NVFP4 holds 2.1× BF16 tokens`,
        COLORS.yellow,
        14.5,
        "center",
      ),
    );
    return nodes;
  },
});

/* 7 — Prefix caching: 2.5x on shared-prefix traffic, free otherwise. */
const prefixCache = concept({
  slug: "prefix-caching",
  title: "Prefix caching: 2.5× on shared prefixes",
  concept: "Hybrid prefix caching with recurrent-state checkpoints",
  explanation:
    "With an 8,192-token shared prefix, prefix caching lifts vLLM from 800 to 1,987 tok/s at c=64 (TTFT 1,265→370 ms) — the largest single-setting effect — and costs ≤1% when it cannot hit.",
  citation: "§5.5, p.9",
  params: [slider("shared", "Shared-prefix fraction", 0, 1, 0.05, 1, "s")],
  tex: (p) => {
    const s = num(p, "shared");
    return [
      `s=${fmt(s)}:\\ \\text{throughput}\\approx${fmt(lerp(800, 1987, s), 0)}\\ \\text{tok/s at } c=64\\ (\\text{schematic in } s)`,
      "\\text{measured endpoints: } 800\\to1987\\ \\text{tok/s},\\ \\mathrm{TTFT}\\ 1265\\to370\\ \\mathrm{ms}",
    ];
  },
  build: (p, t) => {
    const s = num(p, "shared");
    const u = reveal(t, 0.2, 4.5);
    const nodes: SceneNode[] = [
      heading("\\text{Prefix cache: pay prefill once, reuse everywhere}"),
    ];
    // Request rows: shared prefix block (green, cached) + unique tail.
    for (let r = 0; r < 6; r++) {
      const y = 2.5 - r * 0.72;
      const shown = u * 6 > r;
      nodes.push(
        rect(
          `shared-${r}`,
          -7.2 + (s * 8.4) / 2,
          y,
          Math.max(0.04, s * 8.4),
          0.55,
          COLORS.green,
          shown ? 0.85 : 0.15,
        ),
        rect(
          `tail-${r}`,
          -7.2 + s * 8.4 + ((1 - s * 0.55) * 5.6) / 2,
          y,
          (1 - s * 0.55) * 5.6,
          0.55,
          COLORS.blue,
          shown ? 0.7 : 0.15,
        ),
        text(`req-${r}`, -7.55, y, `r${r + 1}`, COLORS.muted, 12, "right"),
      );
    }
    const thr = lerp(800, 1987, s);
    nodes.push(
      text(
        "leg1",
        -7.4,
        -2.35,
        "green: shared 8,192-token prefix (cached, incl. GDN state checkpoint)",
        COLORS.green,
        13.5,
      ),
      text("leg2", -7.4, -2.9, "blue: per-request tail (prefilled fresh)", COLORS.blue, 13.5),
      texLabel(
        "thr",
        1.6,
        -3.6,
        `\\approx${fmt(thr, 0)}\\ \\text{tok/s at } c=64\\ (${fmt(thr / 800, 2)}\\times)`,
        COLORS.yellow,
        16,
      ),
    );
    return nodes;
  },
});

/* 8 — Long context: decode flat, prefill (TTFT) linear. */
const longContext = concept({
  slug: "flat-decode-long-context",
  title: "Decode flat to 256K, TTFT linear",
  concept: "Long-context decode invariance from bounded reads + fixed state",
  explanation:
    "Single-request decode TPOT stays 3.2–4.1 ms from 4K to 256K prompts (fixed GDN state, bounded QSA reads); latency is all prefill, TTFT reaching 9.0 s at 256K with NVFP4 KV.",
  citation: "§5.6 + Figure 3, pp.10–11",
  params: [slider("ctxLog", "Prompt (log2 tokens)", 12, 18, 0.25, 16, "\\log_2 L")],
  tex: (p) => {
    const ctx = 2 ** num(p, "ctxLog");
    const ttft = (ctx / 262144) * 9.0;
    return [
      `L=${fmt(ctx / 1024, 0)}\\mathrm{K}:\\ \\mathrm{TPOT}\\approx3.2\\text{–}4.1\\ \\mathrm{ms},\\ \\mathrm{TTFT}\\approx${fmt(ttft, 2)}\\ \\mathrm{s\\ (NVFP4)}`,
      "\\text{prefill } 34.8\\to29.2\\ \\mathrm{K\\ tok/s}\\ (4\\mathrm{K}\\to256\\mathrm{K,\\ NVFP4})",
    ];
  },
  build: (p, t) => {
    const ctxLog = num(p, "ctxLog");
    const u = reveal(t);
    const mx = (l: number) => -7 + ((l - 12) / 6) * 14;
    // Left scale TPOT ms [0,8] -> y; TTFT s [0,9.5] shares the panel.
    const myTpot = (ms: number) => -2.9 + (ms / 8) * 5.9;
    const myTtft = (sec: number) => -2.9 + (sec / 9.5) * 5.9;
    const tpot = (l: number) => 3.65 + 0.35 * Math.sin(l * 2.3);
    const ttft = (l: number) => (2 ** l / 262144) * 9.0;
    return [
      heading("\\text{Long context: decode flat, prefill linear}"),
      seg("axis", [mx(12), -2.9], [mx(18), -2.9], COLORS.muted, 1),
      plot("tpot", curve(tpot, 12, 18, 70, mx, myTpot, u), COLORS.green, 3),
      plot("ttft", curve(ttft, 12, 18, 70, mx, myTtft, u), COLORS.orange, 3),
      texLabel(
        "tpot-l",
        -6.8,
        myTpot(3.65) + 0.55,
        "\\text{decode TPOT } 3.2\\text{–}4.1\\ \\mathrm{ms}",
        COLORS.green,
        15,
      ),
      texLabel(
        "ttft-l",
        2.2,
        myTtft(9) - 0.15,
        "\\text{TTFT } \\to 9.0\\ \\mathrm{s\\ at\\ 256K}",
        COLORS.orange,
        15,
      ),
      seg("marker", [mx(ctxLog), -2.9], [mx(ctxLog), 3], COLORS.yellow, 1.8),
      dot("mt", [mx(ctxLog), myTpot(tpot(ctxLog))], COLORS.yellow, 5),
      dot("mf", [mx(ctxLog), myTtft(ttft(ctxLog))], COLORS.yellow, 5),
      text("x-l", 0, -3.55, "prompt length 4K → 256K (log scale)", COLORS.muted, 13.5, "center"),
    ];
  },
});

/* 9 — Power cap + energy per token collapses with concurrency. */
const powerEnergy = concept({
  slug: "power-energy-per-token",
  title: "400 W cap; energy/token ÷10 at c=64",
  concept: "Power-bound throughput and energy per million tokens",
  explanation:
    "At c=64 the GPU sits at its 400 W cap (≥90% of samples, mean ≥359 W), and batching collapses energy from 269 to 27 Wh per million output tokens between c=1 and c=64 (vLLM+MTP, W-chat).",
  citation: "§5.7 + Figure 4, p.11",
  params: [slider("concLog", "Concurrency (log2)", 0, 6, 0.25, 4, "\\log_2 c")],
  tex: (p) => {
    const l = num(p, "concLog");
    const wh = 269 * (27 / 269) ** (l / 6);
    return [
      `c=${fmt(2 ** l, 0)}:\\ \\approx${fmt(wh, 0)}\\ \\mathrm{Wh}/10^6\\ \\text{tokens (log-interp. of measured } 269\\to27)`,
      "\\text{board power capped at } 400\\ \\mathrm{W};\\ \\text{idle (loaded)}\\approx113\\ \\mathrm{W}",
    ];
  },
  build: (p, t) => {
    const concLog = num(p, "concLog");
    const u = reveal(t);
    const mx = (l: number) => -7 + (l / 6) * 14;
    const myWh = (wh: number) => -2.9 + ((Math.log10(wh) - 1) / 1.7) * 5.9;
    const wh = (l: number) => 269 * (27 / 269) ** (l / 6);
    const power = (l: number) => lerp(300, 385, Math.min(1, l / 4));
    const myW = (w: number) => -2.9 + (w / 450) * 5.9;
    return [
      heading("\\text{Energy per token collapses; power hits the cap}"),
      seg("cap", [mx(0), myW(400)], [mx(6), myW(400)], COLORS.red, 2),
      texLabel("cap-l", 4.6, myW(400) + 0.3, "400\\ \\mathrm{W\\ cap}", COLORS.red, 15),
      plot("power", curve(power, 0, 6, 60, mx, myW, u), COLORS.orange, 3),
      plot("wh", curve(wh, 0, 6, 60, mx, myWh, u), COLORS.green, 3),
      dot("wh1", [mx(0), myWh(269)], COLORS.green, 6),
      dot("wh64", [mx(6), myWh(27)], COLORS.green, 6),
      texLabel(
        "wh-l",
        -6.8,
        myWh(269) + 0.45,
        "269\\ \\mathrm{Wh}/10^6\\ \\text{tok at } c=1",
        COLORS.green,
        15,
      ),
      texLabel(
        "wh64-l",
        3.1,
        myWh(27) - 0.62,
        "27\\ \\mathrm{Wh}/10^6\\ \\text{at } c=64",
        COLORS.green,
        15,
      ),
      texLabel(
        "pow-l",
        -6.8,
        myW(300) - 0.62,
        "\\text{board power (schematic rise)}",
        COLORS.orange,
        14,
      ),
      seg("marker", [mx(concLog), -2.9], [mx(concLog), 3.1], COLORS.yellow, 1.8),
      dot("mwh", [mx(concLog), myWh(wh(concLog))], COLORS.yellow, 5),
      text("x-l", 0, -3.55, "concurrency c=1 → 64 (log scale)", COLORS.muted, 13.5, "center"),
    ];
  },
});

/* 10 — Admission limit vs memory limit: which binds depends on prompt. */
const admissionVsMemory = concept({
  slug: "admission-vs-memory",
  title: "Admission cap vs memory: which binds?",
  concept: "Engine admission limits vs KV-pool capacity",
  explanation:
    "SGLang+MTP admits at most 48 requests, but its 1.26M-token BF16 pool holds only ~38 prompts of 32K — so short prompts are admission-bound and long ones memory-bound; TokenSpeed's 80-sequence cap binds at both lengths.",
  citation: "§5.2, pp.6–7; Table 2, p.7",
  params: [slider("promptK", "Prompt length (K tokens)", 2, 64, 1, 16, "L_{\\mathrm{K}}")],
  tex: (p) => {
    const promptK = num(p, "promptK");
    const byMemory = Math.floor(1260 / promptK);
    return [
      `L=${fmt(promptK, 0)}\\mathrm{K}:\\ \\text{memory allows}\\approx${byMemory},\\ \\text{admission allows }48\\Rightarrow\\text{binds: ${byMemory < 48 ? "memory" : "admission"}}`,
      "\\text{SGLang+MTP pool } 1.26\\mathrm{M\\ tokens\\ (BF16)};\\ \\text{TokenSpeed cap } 80",
    ];
  },
  build: (p, t) => {
    const promptK = num(p, "promptK");
    const u = reveal(t, 0.2, 4);
    const byMemory = Math.min(140, 1260 / promptK);
    const admission = 48;
    const my = (n: number) => -2.9 + (Math.min(n, 140) / 140) * 5.9;
    const bar = (id: string, x: number, n: number, color: string, hot: boolean) =>
      rect(
        id,
        x,
        (-2.9 + my(n * u)) / 2,
        2.6,
        Math.max(0.03, my(n * u) + 2.9),
        color,
        hot ? 0.95 : 0.45,
      );
    const memoryBinds = byMemory < admission;
    return [
      heading("\\text{Which limit binds: admission or memory?}"),
      seg("axis", [-7.2, -2.9], [7.2, -2.9], COLORS.muted, 1),
      bar("adm", -3.4, admission, COLORS.blue, !memoryBinds),
      bar("mem", 1.2, byMemory, COLORS.orange, memoryBinds),
      bar("ts", 5.2, 80, COLORS.purple, false),
      text("adm-l", -3.4, -3.4, "SGLang admission cap", COLORS.muted, 13, "center"),
      text("mem-l", 1.2, -3.4, `pool ÷ ${fmt(promptK, 0)}K prompt`, COLORS.muted, 13, "center"),
      text("ts-l", 5.2, -3.4, "TokenSpeed cap", COLORS.muted, 13, "center"),
      text("adm-v", -3.4, my(admission) + 0.32, "48", COLORS.blue, 15, "center"),
      text(
        "mem-v",
        1.2,
        my(byMemory) + 0.32,
        `≈${fmt(Math.floor(1260 / promptK), 0)}`,
        COLORS.orange,
        15,
        "center",
      ),
      text("ts-v", 5.2, my(80) + 0.32, "80", COLORS.purple, 15, "center"),
      text(
        "verdict",
        0,
        3.35,
        memoryBinds
          ? `at ${fmt(promptK, 0)}K prompts memory binds first (burst peaked at 38 running for 32K)`
          : `at ${fmt(promptK, 0)}K prompts the admission cap binds; memory has slack`,
        COLORS.yellow,
        14.5,
        "center",
      ),
    ];
  },
});

export const qwenConcepts: readonly ConceptViz[] = [
  hostNgram,
  stateVsKv,
  qsaIndexer,
  mtpDepth,
  mtpLoadFlip,
  kvPrecision,
  prefixCache,
  longContext,
  powerEnergy,
  admissionVsMemory,
];
