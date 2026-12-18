import type { Template } from "./types.js";
import { paperAttention } from "./templates/paper-attention.js";
import { paperDeepseekR1 } from "./templates/paper-deepseek-r1.js";
import { paperDiffusion } from "./templates/paper-diffusion.js";
import { paperFlashAttention } from "./templates/paper-flashattention.js";
import { paperLora } from "./templates/paper-lora.js";
import { paperMamba } from "./templates/paper-mamba.js";
import { paperQwen4 } from "./templates/paper-qwen4.js";
import { paperRiemann } from "./templates/paper-riemann.js";
import { paperScaling } from "./templates/paper-scaling.js";
import { paperWan } from "./templates/paper-wan.js";

/**
 * POC paper visualizations (Jo 2026-12-18): one original interactive
 * Manimize scene per research paper. Manifest + selection rationale +
 * honest status notes: docs/PAPERS.md. PDFs are local-only (gitignored).
 */
export interface PaperEntry {
  readonly template: Template;
  readonly paperTitle: string;
  readonly authors: string;
  readonly year: number;
  readonly arxivId: string;
  /** Core concepts the scene explains. */
  readonly concepts: readonly string[];
  /** Honest caveat where the paper's status needs one. */
  readonly note?: string;
}

export const paperEntries: readonly PaperEntry[] = [
  {
    template: paperAttention,
    paperTitle: "Attention Is All You Need",
    authors: "Vaswani et al.",
    year: 2017,
    arxivId: "1706.03762",
    concepts: [
      "Q/K/V projections",
      "scaled dot-product attention",
      "multi-head attention",
      "positional encoding",
    ],
  },
  {
    template: paperWan,
    paperTitle: "Wan-Animate-2: Pushing the Application Boundaries of Character Animation",
    authors: "Wang et al. (Tongyi Lab)",
    year: 2026,
    arxivId: "2608.06009",
    concepts: [
      "dual-branch Diffusion Transformer",
      "driving video without motion extractors",
      "denoising frames",
      "text viewpoint control",
      "real-time Lite streaming",
    ],
    note: "Latest downloadable Wan paper; Wan 2.5–3.0 are closed/API-only with no paper.",
  },
  {
    template: paperQwen4,
    paperTitle:
      "Qwen4-35B-A3B on One H100: A Deployment-Centric Analysis of a Hybrid Linear/Sparse-Attention Mixture-of-Experts Model",
    authors: "Yadav, Kumar, Zhao",
    year: 2026,
    arxivId: "2612.17856",
    concepts: [
      "sparse MoE routing (256 experts, 8 active)",
      "Gated DeltaNet linear attention",
      "Qwen Sparse Attention",
      "1M-token context",
      "n-gram embedding + MTP",
    ],
    note: "Qwen4-35B-A3B released Dec 2026 (Apache-2.0); no official arXiv tech report found, this is the architecture/deployment analysis.",
  },
  {
    template: paperRiemann,
    paperTitle:
      "On a complete written proof of the Generalized Riemann Hypothesis for Dirichlet L-Functions",
    authors: "Baiying Liu",
    year: 2026,
    arxivId: "2611.38136",
    concepts: [
      "zeta zeros on the critical line Re(s)=½",
      "critical strip",
      "prime counting π(x) vs li(x)",
      "zeros as waves in the error term",
    ],
    note: "Claimed proof following the machine-checked Alpöge Lean proof — NOT peer-reviewed yet.",
  },
  {
    template: paperDiffusion,
    paperTitle: "Denoising Diffusion Probabilistic Models",
    authors: "Ho, Jain, Abbeel",
    year: 2020,
    arxivId: "2006.11239",
    concepts: ["forward noising process", "learned reverse denoising", "beta noise schedule"],
  },
  {
    template: paperFlashAttention,
    paperTitle: "FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness",
    authors: "Dao, Fu, Ermon, Rudra, Ré",
    year: 2022,
    arxivId: "2205.14135",
    concepts: ["Q/K/V tiling", "SRAM vs HBM IO-awareness", "online softmax"],
  },
  {
    template: paperLora,
    paperTitle: "LoRA: Low-Rank Adaptation of Large Language Models",
    authors: "Hu et al.",
    year: 2021,
    arxivId: "2106.09685",
    concepts: [
      "frozen pretrained weights",
      "low-rank update ΔW=BA",
      "trainable-parameter collapse",
      "merge at inference",
    ],
  },
  {
    template: paperMamba,
    paperTitle: "Mamba: Linear-Time Sequence Modeling with Selective State Spaces",
    authors: "Gu, Dao",
    year: 2023,
    arxivId: "2312.00752",
    concepts: [
      "selective state space model",
      "input-dependent B/C/Δ",
      "recurrent state scan",
      "linear vs quadratic sequence cost",
    ],
  },
  {
    template: paperDeepseekR1,
    paperTitle:
      "DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning",
    authors: "DeepSeek-AI et al.",
    year: 2025,
    arxivId: "2501.12948",
    concepts: [
      "GRPO group-relative advantages",
      "no critic network",
      "emergent reasoning / aha moment",
      "reward curves",
    ],
  },
  {
    template: paperScaling,
    paperTitle: "Scaling Laws for Neural Language Models",
    authors: "Kaplan et al.",
    year: 2020,
    arxivId: "2001.08361",
    concepts: [
      "power laws L(N), L(D), L(C)",
      "log-log straight lines",
      "compute-optimal allocation",
      "diminishing returns",
    ],
  },
];

export const paperTemplates: readonly Template[] = paperEntries.map((e) => e.template);
