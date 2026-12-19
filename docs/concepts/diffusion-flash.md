# Concepts stream B: DDPM + FlashAttention

20 mined concepts (10 per paper), each with an original interactive Manimize
template. Mined locally from `research/papers/2006.11239.pdf` and
`research/papers/2205.14135.pdf` (text extracted with pdftotext); citations give
section, PDF page, and equation/algorithm/figure where applicable. No paper
figures or text are reproduced; every scene is an original visualization of the
underlying maths or reported numbers, with schematic elements flagged below.

Code: `packages/templates/src/concepts/diffusion.ts` (`diffusionConcepts`,
`ConceptViz` type, shared engine) and `concepts/flashattention.ts`
(`flashConcepts`, grid renderer). Not yet wired into `index.ts`/router —
integrator registers them. `diffusion.ts` exceeds the 150-line lint cap
(10 concepts + shared engine in one owned file) and needs the same oxlint
`max-lines` override the `templates/paper-*.ts` files already have;
`flashattention.ts` is exactly 150 lines and lint-clean. Machine-readable
mirror: `diffusion-flash.json` (kept in sync by `diffusion-flash.test.ts`).

## Denoising Diffusion Probabilistic Models (Ho, Jain, Abbeel, 2020, arXiv:2006.11239)

| Concept | Citation | Explanation | Visualization |
|---|---|---|---|
| **Forward Markov noising chain** (`concept-diffusion-forward-chain`) — Fixed Gaussian Markov chain | §2, p.2, Eq.(2) | Each step keeps sqrt(1-beta) of the signal and adds sqrt(beta) fresh Gaussian noise. | Chain of five frames (scaled-down steps x0..x100); particle-cloud spread = sqrt(1-(1-beta)^(25i)), the exact accumulated noise std for constant beta. Slider sets per-step beta; time highlights the active frame. Slider: Noise beta [0.001..0.1], default 0.02. |
| **Closed-form jump to x_t** (`concept-diffusion-closed-form-jump`) — Sampling x_t directly from x_0 | §2, p.2, Eq.(4) | Alpha-bar collapses all T noising steps into one Gaussian around a shrunk x_0. | Curve of alphaBar_t vs t=0..1000 under the linear beta schedule (log-product approximation in alphaBarAt). Slider sets beta_T; marker sweeps t. Slider: Beta max [0.005..0.08], default 0.02. |
| **Linear beta schedule and SNR** (`concept-diffusion-beta-schedule-snr`) — Signal-to-noise ratio collapse | §4, p.5 | Beta grows linearly 1e-4 to 0.02 over T=1000, driving SNR at x_T near zero. | Curve of log10(alphaBar_t/(1-alphaBar_t)) vs t; crosses 0 where signal and noise variance are equal. Slider sets beta_T. Slider: Beta max [0.005..0.08], default 0.02. |
| **Variational bound decomposition** (`concept-diffusion-variational-bound`) — ELBO split into L_T, L_{t-1}, L_0 | §2-3, p.3, Eq.(5) | Training minimizes L_T plus per-step KL terms L_{t-1} plus decoder term L_0. | Three bars for L_T (near zero: beta fixed, §3.1), sum of L_{t-1} KL terms (grows with slider T), and L_0. Bar heights are schematic, not measured codelengths. Slider: Steps T [100..1000], default 1000. |
| **Tractable forward posterior** (`concept-diffusion-tractable-posterior`) — Gaussian posterior q(x_{t-1}\|x_t,x_0) | §3.2, p.3, Eqs.(6)-(7) | Conditioned on x_0 the reverse step is a known Gaussian, so KL terms are closed form. | Bars for posterior-mean weight on x_t, variance ratio betaTilde/beta, and retained signal sqrt(alphaBar_t), at scaled step 200*(t/T) with beta=0.01. Slider moves t/T. Slider: t / T [0.05..0.95], default 0.5. |
| **Epsilon-prediction parameterization** (`concept-diffusion-epsilon-prediction`) — Predicting noise instead of the mean | §3.2, p.4, Eq.(11) | The network predicts the added noise epsilon; the reverse mean is rebuilt from it. | Two bars: signal coefficient sqrt(alphaBar_t) vs noise coefficient sqrt(1-alphaBar_t) in x_t. Slider moves t/T; the crossover is where epsilon prediction matters most. Slider: t / T [0.05..0.95], default 0.5. |
| **Simplified training objective** (`concept-diffusion-simplified-objective`) — Dropping the variational weight | §3.4, pp.4-5, Eq.(14) | L_simple drops the Eq.(12) weight, emphasizing small-t denoising and sample quality. | Curve of log10 of the Eq.(12) weight beta_t^2/(2 sigma_t^2 alpha_t (1-alphaBar_t)) with sigma_t^2=beta_t, alpha_t~1, vs log-spaced t. L_simple replaces this decaying weight with a flat 1. Slider sets beta_T. Slider: Beta max [0.005..0.08], default 0.02. |
| **Ancestral reverse sampling** (`concept-diffusion-ancestral-sampling`) — Langevin-like learned denoising chain | §3.2, p.4, Alg.2 | Sampling walks x_T to x_0, subtracting predicted noise and adding sigma_t z each step. | Chain of frames xT..x0 with shrinking particle spread (schematic denoising); slider scales injected noise sigma, showing stochastic vs near-deterministic sampling. Slider: Noise scale sigma [0..1.5], default 1. |
| **Progressive lossy decompression** (`concept-diffusion-progressive-decompression`) — Rate-distortion over reverse time | §4.3, pp.6-7, Figs.5-6 | Coarse structure arrives at tiny rate; most bits polish imperceptible detail. | Bars of CIFAR10 distortion RMSE (paper Table 4) vs reverse steps; bars beyond the slider step count are dimmed to 12%. Full rate 1.78 bits/dim reaches RMSE 0.95; 0.12 bits/dim already reaches RMSE 12. Slider: Reverse steps [100..1000], default 1000. |
| **Latent interpolation, coarse to fine** (`concept-diffusion-latent-interpolation`) — Mixing noised latents before denoising | §4.4, p.8, Fig.8 | Mixing after more diffusion steps blends coarse semantics; at t=0 it mixes pixels. | Chain of blend frames lambda=0..1; particle spread = sqrt(1-alphaBar_t) (noise level at mixing time, schematic mid-blend bump). Slider sets diffusion steps before mixing. Slider: Diffusion steps [0..1000], default 500. |

## FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness (Dao, Fu, Ermon, Rudra, Ré, 2022, arXiv:2205.14135)

| Concept | Citation | Explanation | Visualization |
|---|---|---|---|
| **GPU memory hierarchy: SRAM vs HBM** (`concept-flash-memory-hierarchy`) — Small fast SRAM, large slow HBM | §2.1, p.3, Fig.1 | SRAM is tiny and about 10x faster than HBM; HBM is large and comparatively slow. | Bars of log10 bandwidth in GB/s: DRAM 12.8, HBM (slider 1-2 TB/s), SRAM ~19 TB/s (A100 figures from §2.1/Fig.1). Slider: HBM bandwidth (TB/s) [1..2], default 1.5. |
| **Memory-bound vs compute-bound** (`concept-flash-memory-bound-roofline`) — Arithmetic intensity and the roofline | §2.1, p.3; §2.2, p.4 | Softmax-like ops are memory-bound: attainable FLOPs cap at intensity times bandwidth. | Normalized roofline curve: attainable performance = min(1, intensity*bandwidthScale/16) vs arithmetic intensity (schematic peak=1). Slider scales bandwidth, moving the knee. Slider: Bandwidth scale [0.5..2], default 1. |
| **Standard attention materializes N x N** (`concept-flash-materialized-attention`) — S and P written to HBM | §2.2, p.4, Alg.0 | Standard attention writes the full N x N matrices S and P to HBM: O(N^2) memory. | Solid grid standing for the materialized S/P matrices; grid resolution grows with log2(N) as slider N goes 128..4096, visualizing quadratic footprint. Slider: Sequence length N [128..4096], default 1024. |
| **Tiling Q, K, V into SRAM blocks** (`concept-flash-tiling-sram`) — Blockwise exact attention on-chip | §3.1, p.5, Alg.1 | Q, K, V are split into blocks that fit SRAM; attention is computed block by block. | Attention-matrix grid split into blocks; cell opacity decays with \|i-j\| (schematic attention mass), active block highlighted over time. Slider sets block size B_c, changing block count. Slider: Block size B_c [32..256], default 128. |
| **Online softmax rescaling** (`concept-flash-online-softmax`) — Running max m and sum l per block | §3.1, pp.4-5, Alg.1 | Running max m and sum l rescale each block, so softmax needs no full row at once. | Bars: rescaled old sum e^{-Delta m} l, new block sum, and combined l'. Slider sets how much the new block raises the running max. Slider: New max shift [0..3], default 1. |
| **IO complexity and lower bound** (`concept-flash-io-complexity`) — HBM accesses Theta(N^2 d^2 / M) | §3.2, p.6, Thm.2, Prop.3 | FlashAttention HBM accesses scale as N^2 d^2 / M, and no exact algorithm beats it. | Curve of FlashAttention HBM accesses (millions, d=64) = N^2 d^2/M vs N. Slider sets SRAM size M; larger SRAM, fewer accesses, until the Prop.3 lower bound. Slider: SRAM size M (KB) [20..200], default 100. |
| **Recomputation in the backward pass** (`concept-flash-recomputation-backward`) — Store O, m, l; recompute S, P | §3.1, p.5; App.B, p.20 | Store only O and softmax stats (m, l); recompute S and P on-chip in the backward pass. | Bars of log10 stored entries: standard 2N^2 (S and P) vs FlashAttention 66N (O with d=64 plus m, l). Slider sets N; gap widens quadratically. Slider: Sequence length N [512..8192], default 2048. |
| **Exact attention, linear memory** (`concept-flash-linear-memory-exact`) — O(N) extra memory, same output | §3.1, p.5, Thm.1; §4.3, p.10 | Exact attention with O(N) extra memory: same output, linear footprint in N. | Curve of stored entries (millions) = d*N vs N up to 64K, linear where standard attention is quadratic. Slider sets head dimension d. Slider: Head dimension d [32..128], default 64. |
| **Block-sparse FlashAttention** (`concept-flash-block-sparse`) — Skipping zero blocks saves IO | §3.3, pp.6-7, Prop.4 | Block-sparse FlashAttention skips zero blocks; IO falls in proportion to sparsity. | 10x10 block grid; kept blocks (deterministic hash rank < s) are bright, skipped blocks near-invisible. Slider sets kept fraction s. Slider: Kept blocks s [0.05..1], default 0.25. |
| **Measured speedups, exact attention** (`concept-flash-measured-speedups`) — BERT, GPT-2, LRA end-to-end gains | §4, pp.7-10, Figs.1-3 | Exact attention, faster everywhere: BERT 15%, GPT-2 up to 3x, LRA 2.4x end to end. | Bars of reported speedups: BERT 1.15x, GPT-2 3x, LRA 2.4x (paper Tables 1-3). Attention bar interpolates schematically with slider N toward the Fig.1 7.6x GPT-2 attention speedup. Slider: Sequence length N [128..2048], default 1024. |

## Honest-status notes

- DDPM alphaBar curves use a log-product approximation of prod(1-beta_t)
  (`alphaBarAt`), accurate to well under 1% for beta_T <= 0.08.
- DDPM forward-chain frames use scaled-down steps (x0..x100) for legibility;
  the schedule maths is unchanged. Variational-bound bar heights and
  ancestral-sampling spreads are schematic; rate-distortion bars are the
  paper's Table 4 RMSE values.
- FlashAttention roofline peak, tiling attention-mass decay, block-sparse
  mask pattern, and the attention-speedup interpolation are schematic;
  bandwidths, complexity formulas, stored-entry counts, and BERT/GPT-2/LRA
  speedups are the paper's reported figures.
- Every template is deterministic (no Math.random), has at least one slider,
  KaTeX labels, and valid IR at t=0/mid/end — asserted in
  `concepts/diffusion-flash.test.ts`.
