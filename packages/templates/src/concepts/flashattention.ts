import type { SceneNode } from "@manimize/ir/frame";
import { COLORS } from "../shared.js";
import { conceptFactory, labeled, vizNodes, vizRect, type ConceptSpec } from "./diffusion.js";
import type { ConceptViz } from "./index.js";

/** Grid renderer for attention-matrix concepts; other modes reuse vizNodes
 * from diffusion.ts, which defines the shared engine (type: ./index.ts). */
function gridNodes(...[mode, values, u]: Parameters<typeof vizNodes>): SceneNode[] {
  if (mode !== "grid") return vizNodes(mode, values, u);
  const cols = Math.ceil(Math.sqrt(values.length));
  const rows = Math.ceil(values.length / cols);
  const max = Math.max(1e-9, ...values.map(([, v]) => Math.abs(v)));
  const active = Math.min(values.length - 1, Math.floor(u * values.length));
  return values.map(([, v], i) =>
    vizRect([
      `cell-${i}`,
      -6 + (12 / cols) * ((i % cols) + 0.5),
      1.9 - (3.8 / rows) * (Math.floor(i / cols) + 0.5),
      (12 / cols) * 0.88,
      (3.8 / rows) * 0.88,
      i === active ? COLORS.yellow : COLORS.blue,
      0.08 + (0.92 * Math.abs(v)) / max,
    ]),
  );
}
const defineFlash = conceptFactory(
  "flash-attention",
  "FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness",
  "2205.14135",
  "flash",
  gridNodes,
);
export const flashConcepts: readonly ConceptViz[] = (
  [
    [
      ["memory-hierarchy", "GPU memory hierarchy: SRAM vs HBM", "Small fast SRAM, large slow HBM"],
      [
        "§2.1, p.3, Fig.1",
        "bars",
        ["hbmBw", "HBM bandwidth (TB/s)", 1, 2, 1.5, "\\mathrm{BW}_{HBM}"],
      ],
      "SRAM is tiny and about 10x faster than HBM; HBM is large and comparatively slow.",
      "\\log_{10}(\\mathrm{GB/s}):\\ \\text{SRAM }19\\ \\mathrm{TB/s}\\gg\\text{HBM }1.5\\text{-}2",
      (v) =>
        [
          ["DRAM", Math.log10(12.8)],
          ["HBM", Math.log10(v * 1000)],
          ["SRAM", Math.log10(19000)],
        ] as const,
    ],
    [
      [
        "memory-bound-roofline",
        "Memory-bound vs compute-bound",
        "Arithmetic intensity and the roofline",
      ],
      ["§2.1, p.3; §2.2, p.4", "curve", ["bwScale", "Bandwidth scale", 0.5, 2, 1, "s_{BW}"]],
      "Softmax-like ops are memory-bound: attainable FLOPs cap at intensity times bandwidth.",
      "\\text{attainable}=\\min(\\text{peak},\\ \\text{intensity}\\times\\mathrm{BW})",
      (v) => labeled([1, 2, 4, 8, 16, 32, 64], (i) => Math.min(1, (i * v) / 16)),
    ],
    [
      ["materialized-attention", "Standard attention materializes N x N", "S and P written to HBM"],
      ["§2.2, p.4, Alg.0", "grid", ["seqLen", "Sequence length N", 128, 4096, 1024, "N"]],
      "Standard attention writes the full N x N matrices S and P to HBM: O(N^2) memory.",
      "S=QK^\\top,\\ P=\\mathrm{softmax}(S)\\in\\mathbb{R}^{N\\times N}",
      (v) => {
        const k = Math.min(9, Math.max(4, 4 + Math.round(Math.log2(v / 128))));
        return Array.from({ length: k * k }, () => ["", 1] as const);
      },
    ],
    [
      ["tiling-sram", "Tiling Q, K, V into SRAM blocks", "Blockwise exact attention on-chip"],
      ["§3.1, p.5, Alg.1", "grid", ["blockSize", "Block size B_c", 32, 256, 128, "B_c"]],
      "Q, K, V are split into blocks that fit SRAM; attention is computed block by block.",
      "B_c=\\lceil M/(4d)\\rceil,\\ B_r=\\min(\\lceil M/(4d)\\rceil,d)",
      (v) => {
        const k = Math.min(12, Math.max(4, Math.round(1024 / v)));
        return Array.from(
          { length: k * k },
          (_, idx) => ["", Math.exp(-Math.abs(Math.floor(idx / k) - (idx % k)) / 2)] as const,
        );
      },
    ],
    [
      ["online-softmax", "Online softmax rescaling", "Running max m and sum l per block"],
      ["§3.1, pp.4-5, Alg.1", "bars", ["maxShift", "New max shift", 0, 3, 1, "\\Delta m"]],
      "Running max m and sum l rescale each block, so softmax needs no full row at once.",
      "\\ell'=e^{m-m'}\\ell+e^{\\tilde m-m'}\\tilde\\ell,\\ m'=\\max(m,\\tilde m)",
      (v) =>
        [
          ["old ℓ rescaled", Math.exp(-v)],
          ["new block ℓ̃", 1],
          ["combined ℓ′", Math.exp(-v) + 1],
        ] as const,
    ],
    [
      ["io-complexity", "IO complexity and lower bound", "HBM accesses Theta(N^2 d^2 / M)"],
      ["§3.2, p.6, Thm.2, Prop.3", "curve", ["sramKb", "SRAM size M (KB)", 20, 200, 100, "M"]],
      "FlashAttention HBM accesses scale as N^2 d^2 / M, and no exact algorithm beats it.",
      "\\Theta(Nd+N^2)\\ \\text{vs}\\ \\Theta(N^2d^2/M)",
      (v) => labeled([512, 1024, 2048, 4096, 8192], (n) => (n * n * 4096) / (v * 1024) / 1e6),
    ],
    [
      [
        "recomputation-backward",
        "Recomputation in the backward pass",
        "Store O, m, l; recompute S, P",
      ],
      ["§3.1, p.5; App.B, p.20", "bars", ["seqLen", "Sequence length N", 512, 8192, 2048, "N"]],
      "Store only O and softmax stats (m, l); recompute S and P on-chip in the backward pass.",
      "\\text{store }O,m,\\ell;\\ \\text{recompute }S,P\\ \\text{(log}_{10}\\text{ entries)}",
      (v) =>
        [
          ["store S,P", Math.log10(2 * v * v)],
          ["store O,m,ℓ", Math.log10(66 * v)],
        ] as const,
    ],
    [
      ["linear-memory-exact", "Exact attention, linear memory", "O(N) extra memory, same output"],
      ["§3.1, p.5, Thm.1; §4.3, p.10", "curve", ["headDim", "Head dimension d", 32, 128, 64, "d"]],
      "Exact attention with O(N) extra memory: same output, linear footprint in N.",
      "O=\\mathrm{softmax}(QK^\\top)V,\\ O(N)\\ \\text{extra memory}",
      (v) => labeled([1000, 4000, 16000, 32000, 64000], (n) => (v * n) / 1e6),
    ],
    [
      ["block-sparse", "Block-sparse FlashAttention", "Skipping zero blocks saves IO"],
      ["§3.3, pp.6-7, Prop.4", "grid", ["kept", "Kept blocks s", 0.05, 1, 0.25, "s"]],
      "Block-sparse FlashAttention skips zero blocks; IO falls in proportion to sparsity.",
      "\\Theta(Nd+N^2d^2s/M)",
      (v) =>
        Array.from({ length: 100 }, (_, idx) => {
          const i = Math.floor(idx / 10);
          const j = idx % 10;
          const rank = ((i * 7 + j * 13) % 100) / 100;
          return ["", rank < v ? Math.exp(-Math.abs(i - j) / 3) : 0.03] as const;
        }),
    ],
    [
      [
        "measured-speedups",
        "Measured speedups, exact attention",
        "BERT, GPT-2, LRA end-to-end gains",
      ],
      ["§4, pp.7-10, Figs.1-3", "bars", ["seqLen", "Sequence length N", 128, 2048, 1024, "N"]],
      "Exact attention, faster everywhere: BERT 15%, GPT-2 up to 3x, LRA 2.4x end to end.",
      "\\text{BERT }1.15\\times,\\ \\text{GPT-2 }3\\times,\\ \\text{LRA }2.4\\times",
      (v) =>
        [
          ["BERT", 1.15],
          ["GPT-2", 3],
          ["LRA", 2.4],
          ["attention", Math.min(7.6, 1 + Math.log2(v / 128) * 1.65)],
        ] as const,
    ],
  ] satisfies readonly ConceptSpec[]
).map(defineFlash);
