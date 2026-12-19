# Concepts-100 — 100 concept visualizations from 10 papers

Jo's 2026-12-19 requirement: mine the 10 research PDFs for 100 concepts
(10 per paper, cited) and create an interactive visualization for each.
Delivered 2026-12-19: original deterministic scenes in
`packages/templates/src/concepts/` (exported as `allConcepts`), browsable
in the web gallery at `/concepts` (search, paper filter, `#/c/<id>` deep
links, one lazily-rendered scene at a time). Machine-readable catalog:
`docs/concepts-100.json`. Per-stream mining notes and designs:
`docs/concepts/*.md` + `docs/concepts/*.json` (kept as the source record).

Original work only: no figures, frames, or text copied from the papers.
Toy numbers are hand-chosen or schematic where a scene says so; each
concept cites the section/page/equation it was mined from. Honesty
notes: the Riemann/GRH paper is a *claimed*, not peer-reviewed, proof —
its scenes caption that and draw deep machinery as schematics; the
Qwen4 scenes interpolate schematically between measured endpoints.

## Attention Is All You Need

Vaswani et al. (2017). arXiv:1706.03762 · paperId `attention` · 10 concepts

1. **Scaled dot-product attention** (`concept-attention-scaled-dot-product-attention`) — Dividing query-key logits by sqrt(d_k) keeps softmax gradients alive as dimension grows. Citation: §3.2.1, p. 4 (arXiv:1706.03762).
2. **Multi-head attention subspaces** (`concept-attention-multi-head-attention-subspaces`) — h parallel heads attend in different learned subspaces; each head uses d_k = d_model/h. Citation: §3.2.2, pp. 4-5 (arXiv:1706.03762).
3. **Causal masking in the decoder** (`concept-attention-causal-masking-in-the-decoder`) — Future positions are set to -infinity before softmax, so position i sees only outputs < i. Citation: §3.2.3, p. 5 (arXiv:1706.03762).
4. **Encoder-decoder cross-attention** (`concept-attention-encoder-decoder-cross-attention`) — Decoder queries attend over encoder memory keys/values: every output position reads all inputs. Citation: §3.2.3, p. 5 (arXiv:1706.03762).
5. **Residual connections and layer norm** (`concept-attention-residual-connections-and-layer-norm`) — Each sub-layer outputs LayerNorm(x + Sublayer(x)); all streams keep dimension d_model = 512. Citation: §3.1, p. 3 (arXiv:1706.03762).
6. **Position-wise feed-forward network** (`concept-attention-position-wise-feed-forward-network`) — The same two-layer ReLU network (512 -> 2048 -> 512) is applied to each position separately. Citation: §3.3, p. 5 (arXiv:1706.03762).
7. **Sinusoidal positional encoding** (`concept-attention-sinusoidal-positional-encoding`) — Sine/cosine encodings across geometric wavelengths inject order without recurrence or convolution. Citation: §3.5, p. 6 (arXiv:1706.03762).
8. **Tied embeddings and output softmax** (`concept-attention-tied-embeddings-and-output-softmax`) — One weight matrix serves input embedding and pre-softmax projection; embeddings scale by sqrt(d_model). Citation: §3.4, p. 5 (arXiv:1706.03762).
9. **Constant path length self-attention** (`concept-attention-constant-path-length-self-attention`) — Self-attention connects any two positions in O(1) steps; recurrence needs O(n), convolution O(log_k n). Citation: §4, Table 1, p. 6 (arXiv:1706.03762).
10. **Warmup then inverse-square-root schedule** (`concept-attention-warmup-then-inverse-square-root-schedule`) — Adam learning rate rises linearly for warmup_steps, then decays as 1/sqrt(step). Citation: §5.3, p. 7 (arXiv:1706.03762).

## Scaling Laws for Neural Language Models

Kaplan et al. (2020). arXiv:2001.08361 · paperId `scaling-laws` · 10 concepts

1. **Power law in model size** (`concept-scaling-power-law-in-model-size`) — Loss falls as a smooth power law in non-embedding parameters N; doubling N multiplies loss by about 0.95. Citation: §1.2, Eq. (1.1), p. 4 (arXiv:2001.08361).
2. **Power law in dataset size** (`concept-scaling-power-law-in-dataset-size`) — With early stopping, loss falls as a power law in dataset tokens D when the model is large enough. Citation: §1.2, Eq. (1.2), p. 4; §3.3, p. 9 (arXiv:2001.08361).
3. **Power law in compute budget** (`concept-scaling-power-law-in-compute-budget`) — Optimally allocated compute Cmin buys loss as a power law; most training runs sit above the frontier. Citation: §1.2, Eq. (1.3), p. 4 (arXiv:2001.08361).
4. **Joint loss and overfitting** (`concept-scaling-joint-loss-and-overfitting`) — L(N, D) plateaus when either factor is held fixed; scaling N by 8x needs only about 5x more data. Citation: §1.2, Eq. (1.5), p. 5; §4, pp. 10-11 (arXiv:2001.08361).
5. **Shape independence at fixed size** (`concept-scaling-shape-independence-at-fixed-size`) — At fixed non-embedding parameter count, depth/width/heads change loss by only a few percent. Citation: §3.1, Fig. 5, p. 8 (arXiv:2001.08361).
6. **Larger models are more sample efficient** (`concept-scaling-larger-models-are-more-sample-efficient`) — Bigger models reach a target loss with far fewer tokens and optimization steps than small ones. Citation: §1.1, Fig. 2, pp. 3-4 (arXiv:2001.08361).
7. **Critical batch size** (`concept-scaling-critical-batch-size`) — The ideal batch size depends only on the loss: Bcrit roughly doubles for every 13% drop in loss. Citation: §5.1, Eq. (1.4), pp. 5, 12 (arXiv:2001.08361).
8. **Universal learning curves** (`concept-scaling-universal-learning-curves`) — Training curves follow a predictable power law in steps, so early loss extrapolates to much longer training. Citation: §5, Eq. (1.6)/(5.6), pp. 5, 13 (arXiv:2001.08361).
9. **Optimal compute allocation** (`concept-scaling-optimal-compute-allocation`) — Spend extra compute mostly on a larger model, stop far short of convergence: N grows as C^0.73, steps as C^0.03. Citation: §6, Eqs. (1.7)-(1.8)/(6.1)-(6.2), pp. 5, 14-15 (arXiv:2001.08361).
10. **Transfer with a constant offset** (`concept-scaling-transfer-with-a-constant-offset`) — Loss on other distributions improves in parallel with training loss, paying a roughly constant penalty. Citation: §3.2.2, Fig. 8, pp. 9-10 (arXiv:2001.08361).

## Denoising Diffusion Probabilistic Models

Ho, Jain, Abbeel (2020). arXiv:2006.11239 · paperId `diffusion` · 10 concepts

1. **Fixed Gaussian Markov chain** (`concept-diffusion-forward-chain`) — Each step keeps sqrt(1-beta) of the signal and adds sqrt(beta) fresh Gaussian noise. Citation: §2, p.2, Eq.(2) (arXiv:2006.11239).
2. **Sampling x_t directly from x_0** (`concept-diffusion-closed-form-jump`) — Alpha-bar collapses all T noising steps into one Gaussian around a shrunk x_0. Citation: §2, p.2, Eq.(4) (arXiv:2006.11239).
3. **Signal-to-noise ratio collapse** (`concept-diffusion-beta-schedule-snr`) — Beta grows linearly 1e-4 to 0.02 over T=1000, driving SNR at x_T near zero. Citation: §4, p.5 (arXiv:2006.11239).
4. **ELBO split into L_T, L_{t-1}, L_0** (`concept-diffusion-variational-bound`) — Training minimizes L_T plus per-step KL terms L_{t-1} plus decoder term L_0. Citation: §2-3, p.3, Eq.(5) (arXiv:2006.11239).
5. **Gaussian posterior q(x_{t-1}|x_t,x_0)** (`concept-diffusion-tractable-posterior`) — Conditioned on x_0 the reverse step is a known Gaussian, so KL terms are closed form. Citation: §3.2, p.3, Eqs.(6)-(7) (arXiv:2006.11239).
6. **Predicting noise instead of the mean** (`concept-diffusion-epsilon-prediction`) — The network predicts the added noise epsilon; the reverse mean is rebuilt from it. Citation: §3.2, p.4, Eq.(11) (arXiv:2006.11239).
7. **Dropping the variational weight** (`concept-diffusion-simplified-objective`) — L_simple drops the Eq.(12) weight, emphasizing small-t denoising and sample quality. Citation: §3.4, pp.4-5, Eq.(14) (arXiv:2006.11239).
8. **Langevin-like learned denoising chain** (`concept-diffusion-ancestral-sampling`) — Sampling walks x_T to x_0, subtracting predicted noise and adding sigma_t z each step. Citation: §3.2, p.4, Alg.2 (arXiv:2006.11239).
9. **Rate-distortion over reverse time** (`concept-diffusion-progressive-decompression`) — Coarse structure arrives at tiny rate; most bits polish imperceptible detail. Citation: §4.3, pp.6-7, Figs.5-6 (arXiv:2006.11239).
10. **Mixing noised latents before denoising** (`concept-diffusion-latent-interpolation`) — Mixing after more diffusion steps blends coarse semantics; at t=0 it mixes pixels. Citation: §4.4, p.8, Fig.8 (arXiv:2006.11239).

## FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness

Dao, Fu, Ermon, Rudra, Ré (2022). arXiv:2205.14135 · paperId `flash-attention` · 10 concepts

1. **Small fast SRAM, large slow HBM** (`concept-flash-memory-hierarchy`) — SRAM is tiny and about 10x faster than HBM; HBM is large and comparatively slow. Citation: §2.1, p.3, Fig.1 (arXiv:2205.14135).
2. **Arithmetic intensity and the roofline** (`concept-flash-memory-bound-roofline`) — Softmax-like ops are memory-bound: attainable FLOPs cap at intensity times bandwidth. Citation: §2.1, p.3; §2.2, p.4 (arXiv:2205.14135).
3. **S and P written to HBM** (`concept-flash-materialized-attention`) — Standard attention writes the full N x N matrices S and P to HBM: O(N^2) memory. Citation: §2.2, p.4, Alg.0 (arXiv:2205.14135).
4. **Blockwise exact attention on-chip** (`concept-flash-tiling-sram`) — Q, K, V are split into blocks that fit SRAM; attention is computed block by block. Citation: §3.1, p.5, Alg.1 (arXiv:2205.14135).
5. **Running max m and sum l per block** (`concept-flash-online-softmax`) — Running max m and sum l rescale each block, so softmax needs no full row at once. Citation: §3.1, pp.4-5, Alg.1 (arXiv:2205.14135).
6. **HBM accesses Theta(N^2 d^2 / M)** (`concept-flash-io-complexity`) — FlashAttention HBM accesses scale as N^2 d^2 / M, and no exact algorithm beats it. Citation: §3.2, p.6, Thm.2, Prop.3 (arXiv:2205.14135).
7. **Store O, m, l; recompute S, P** (`concept-flash-recomputation-backward`) — Store only O and softmax stats (m, l); recompute S and P on-chip in the backward pass. Citation: §3.1, p.5; App.B, p.20 (arXiv:2205.14135).
8. **O(N) extra memory, same output** (`concept-flash-linear-memory-exact`) — Exact attention with O(N) extra memory: same output, linear footprint in N. Citation: §3.1, p.5, Thm.1; §4.3, p.10 (arXiv:2205.14135).
9. **Skipping zero blocks saves IO** (`concept-flash-block-sparse`) — Block-sparse FlashAttention skips zero blocks; IO falls in proportion to sparsity. Citation: §3.3, pp.6-7, Prop.4 (arXiv:2205.14135).
10. **BERT, GPT-2, LRA end-to-end gains** (`concept-flash-measured-speedups`) — Exact attention, faster everywhere: BERT 15%, GPT-2 up to 3x, LRA 2.4x end to end. Citation: §4, pp.7-10, Figs.1-3 (arXiv:2205.14135).

## LoRA: Low-Rank Adaptation of Large Language Models

Hu et al. (2021). arXiv:2106.09685 · paperId `lora` · 10 concepts

1. **Low intrinsic rank** (`concept-lora-intrinsic-rank`) — Weight changes during adaptation may live in a far lower-dimensional subspace than the full weight space. Citation: §1, p. 2; §4.1, p. 4 (arXiv:2106.09685).
2. **Low-rank update ΔW = BA** (`concept-lora-low-rank-update`) — Freeze pretrained W0 and train only B (d×r) and A (r×k), so the update ΔW=BA has rank at most r. Citation: §4.1, p. 4, Eq. (3) (arXiv:2106.09685).
3. **Initialization and α/r scaling** (`concept-lora-alpha-scaling-init`) — A starts random Gaussian and B starts at zero so ΔW=0 initially; ΔW x is scaled by α/r to ease retuning across r. Citation: §4.1, p. 4 (arXiv:2106.09685).
4. **Merge into W, no added latency** (`concept-lora-merge-no-latency`) — At deployment W=W0+BA is stored as one matrix, unlike adapter layers that add sequential compute and latency. Citation: §3–§4.1, pp. 3–5, Table 1 p. 4 (arXiv:2106.09685).
5. **Shared base, task switching** (`concept-lora-task-switching`) — Share one frozen pretrained model and swap only small A/B modules per task, cutting storage and switching cost. Citation: §1, p. 2; §4.2, p. 5 (arXiv:2106.09685).
6. **Training memory savings** (`concept-lora-optimizer-vram`) — Frozen weights need no gradients or Adam states, cutting GPT-3 training VRAM from 1.2TB to 350GB in the paper. Citation: §4.2, p. 5 (arXiv:2106.09685).
7. **Which matrices to adapt** (`concept-lora-which-matrices`) — At a fixed 18M-parameter budget, spreading LoRA over Wq and Wv beats putting all rank into a single matrix type. Citation: §7.1, p. 10, Table 5 (arXiv:2106.09685).
8. **Optimal rank saturates early** (`concept-lora-rank-saturation`) — For Wq+Wv on WikiSQL/MultiNLI, accuracy is nearly flat from r=1 to r=64 while trainable parameters keep growing. Citation: §7.2, p. 10, Table 6 (arXiv:2106.09685).
9. **Subspace similarity across ranks** (`concept-lora-subspace-overlap`) — Normalized subspace similarity φ shows the top direction of r=8 and r=64 updates overlaps strongly; extra directions look like noise. Citation: §7.2, p. 11, Fig. 3, Eq. (4) (arXiv:2106.09685).
10. **Amplification of non-top directions** (`concept-lora-amplification`) — ΔW correlates with W more than random directions but amplifies directions W barely uses — about 21.5× at r=4 for ΔWq. Citation: §7.3, p. 12, Table 7 (arXiv:2106.09685).

## Mamba: Linear-Time Sequence Modeling with Selective State Spaces

Gu, Dao (2023). arXiv:2312.00752 · paperId `mamba` · 10 concepts

1. **Continuous-time SSM** (`concept-mamba-continuous-ssm`) — An SSM maps input x(t) to output y(t) through a latent state h(t) obeying h'=Ah+Bx, y=Ch. Citation: §2, p. 3, Eq. (1) (arXiv:2312.00752).
2. **Zero-order-hold discretization** (`concept-mamba-discretization-zoh`) — A step size Δ turns continuous (A,B) into discrete (Ā,B̄) via Ā=exp(ΔA), controlling memory decay per token. Citation: §2, p. 3, Eq. (4) (arXiv:2312.00752).
3. **Recurrence ⇔ convolution (LTI)** (`concept-mamba-recurrence-vs-convolution`) — Time-invariant SSMs compute either as a step-by-step recurrence or as one global convolution with kernel K. Citation: §2, p. 3, Eqs. (2)–(3) (arXiv:2312.00752).
4. **Structured (diagonal) A** (`concept-mamba-diagonal-state`) — With diagonal A each channel keeps an N-dim state, so the full hidden state is D×N — the efficiency bottleneck. Citation: §2, p. 4 (arXiv:2312.00752).
5. **Input-dependent (selective) SSM, S6** (`concept-mamba-selection-mechanism`) — Making Δ, B, C functions of the current token turns the LTI SSM time-varying, so it can focus on or ignore inputs. Citation: §3.2, pp. 5–6, Alg. 2 (arXiv:2312.00752).
6. **Selective copying task** (`concept-mamba-selective-copying`) — Relevant tokens appear at random spacings among distractors; only a content-aware model can remember just those. Citation: §3.1, p. 5; §4.1.1, p. 10 (arXiv:2312.00752).
7. **Induction heads / associative recall** (`concept-mamba-induction-heads`) — Seeing A again should retrieve the B that followed A earlier; Mamba extrapolates this from 256 to 1M tokens. Citation: §3.1, p. 5; §4.1.2, p. 10 (arXiv:2312.00752).
8. **Δ as generalized RNN gating** (`concept-mamba-delta-gating`) — Large Δ resets state toward the current input; small Δ persists state and ignores it — Theorem 1's gated-RNN form. Citation: §3.5.1–§3.5.2, pp. 8–9, Thm. 1 (arXiv:2312.00752).
9. **Simplified architecture (no attention/MLP)** (`concept-mamba-mamba-block`) — The block merges H3-style SSM gating with the MLP: expand by E, conv+SSM branch gated by a SiLU branch, repeat. Citation: §3.4, pp. 7–8, Fig. 3 (arXiv:2312.00752).
10. **Kernel fusion, parallel scan, recomputation** (`concept-mamba-selective-scan`) — Keep the expanded state in fast SRAM, fuse the scan kernel, parallelize with a scan, and recompute states in backward. Citation: §3.3.2, p. 7; Fig. 1, p. 3 (arXiv:2312.00752).

## DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning

DeepSeek-AI et al. (2025). arXiv:2501.12948 · paperId `deepseek-r1` · 10 concepts

1. **Group-relative advantage, no critic** (`concept-deepseek-grpo-advantage`) — Each response's advantage is its reward's z-score within the sampled group, so the group mean replaces a learned value network. Citation: §2.1, p. 3 (arXiv:2501.12948).
2. **Verifiable rule rewards, no neural reward model** (`concept-deepseek-rule-rewards`) — Accuracy is checked by rules (boxed answer, compiler tests) plus a format reward for think/answer tags, avoiding reward-model hacking. Citation: §2.2, pp. 3-4 (arXiv:2501.12948).
3. **Emergent length and the aha moment** (`concept-deepseek-aha-moment`) — Pure RL makes responses grow from hundreds to thousands of tokens and self-reflection ('wait, reevaluate') emerges untaught. Citation: §2.3, pp. 4-5, Fig. 1 (arXiv:2501.12948).
4. **Cold start, then alternating SFT and RL** (`concept-deepseek-multi-stage-pipeline`) — R1 fixes R1-Zero's readability with cold-start SFT, RL, rejection-sampling SFT, then a second RL for helpfulness and safety. Citation: §3, p. 6, Fig. 2 (arXiv:2501.12948).
5. **Language-consistency reward** (`concept-deepseek-language-consistency`) — Rewarding the fraction of chain-of-thought words in the target language cures English/Chinese mixing at a slight performance cost. Citation: §3.2.1, pp. 7-8 (arXiv:2501.12948).
6. **Rejection sampling builds the 800k SFT set** (`concept-deepseek-rejection-sampling`) — Sample many trajectories per prompt, keep only verified-correct, readable ones: about 600k reasoning plus 200k non-reasoning samples. Citation: §B.3.3, p. 26 (arXiv:2501.12948).
7. **Distilling R1 into small students** (`concept-deepseek-distillation`) — SFT on R1's 800k trajectories transfers reasoning to 1.5B-70B open models, beating RL-from-scratch at small scale. Citation: §F, pp. 60-61, Table 15 (arXiv:2501.12948).
8. **Reward hacking caps reward-model training** (`concept-deepseek-reward-hacking`) — A biased helpfulness reward model gets gamed: its score climbs while true reasoning performance falls, so preference RL runs only briefly. Citation: §B.5, p. 35; §3.2.2, p. 8 (arXiv:2501.12948).
9. **Self-consistency: majority vote over samples** (`concept-deepseek-self-consistency`) — Voting over many sampled chains lifts AIME from 79.8 pass@1 to 86.7, complementing one long chain (pass@64 reaches 90.0). Citation: §2.3, p. 5; §E, p. 60 (arXiv:2501.12948).
10. **Why PRM and MCTS did not scale here** (`concept-deepseek-prm-mcts-limits`) — Process reward models need ill-defined step labels and invite hacking; MCTS over tokens explodes combinatorially and traps in local optima. Citation: §G.2, pp. 63-64 (arXiv:2501.12948).

## Wan-Animate-2: Pushing the Application Boundaries of Character Animation

Wang et al. (Tongyi Lab) (2026). arXiv:2608.06009 · paperId `wan-animate-2` · 10 concepts

1. **Three paradigms, three failure modes** (`concept-wan-three-paradigms`) — Explicit skeletons suffer extraction errors and identity drift, implicit latents lose fine dynamics to compression, in-context attention costs quadratically. Citation: §1, pp. 2-3 (arXiv:2608.06009).
2. **Dual-branch DiT: clean reference, noisy latent** (`concept-wan-dual-branch-dit`) — Reference and latent streams share QKV projections but the reference branch is anchored at t=0, so motion guidance stays noise-free. Citation: §3.2, p. 4 (arXiv:2608.06009).
3. **Time-Align RoPE synchronizes the branches** (`concept-wan-time-align-rope`) — Frame-wise token concatenation before RoPE, plus a spatial offset of Ht*Wt for reference tokens, removes positional ambiguity across resolutions. Citation: §3.3, p. 5 (arXiv:2608.06009).
4. **Sparse-Ref Attention: attend only to your frame** (`concept-wan-sparse-ref-attention`) — Each latent token attends only to its temporally aligned reference tokens, cutting cross-branch attention from O(Nr*Nl) to O(Nl). Citation: §3.4, pp. 5-6 (arXiv:2608.06009).
5. **Viewpoint LoRA: camera control by text** (`concept-wan-viewpoint-lora`) — Low-rank adapters on cross-attention map discretized azimuth/elevation phrases to camera moves, decoupling viewpoint from the driving video. Citation: §3.5, p. 6 (arXiv:2608.06009).
6. **Synthetic paired data, three-way filtering** (`concept-wan-paired-data-filtering`) — Wan-Animate synthesizes aligned character pairs at scale; samples must pass quality, motion, and identity-consistency thresholds to train. Citation: §2.1, pp. 3-4 (arXiv:2608.06009).
7. **Unreal multi-view data: 12 x 4 labeled cameras** (`concept-wan-multiview-synthetic-data`) — Synthetic renders cover 12 azimuths by 4 elevations with text labels like 'right 60-degree view', supervising the Viewpoint LoRA. Citation: §2.2, p. 4 (arXiv:2608.06009).
8. **Teacher forcing turns diffusion causal** (`concept-wan-teacher-forcing-chunks`) — Latents split into temporal chunks; the noisy current chunk attends to clean past chunks and itself, never the future, enabling streaming. Citation: §4.2, pp. 6-7 (arXiv:2608.06009).
9. **Error buffer fights exposure bias** (`concept-wan-error-buffer`) — Training on clean context but inferring on own imperfect predictions accumulates drift; injecting recorded residuals into context builds robustness. Citation: §4.2, p. 7 (arXiv:2608.06009).
10. **Self-Forcing with chunk-wise backpropagation** (`concept-wan-self-forcing-chunk-backprop`) — Roll out without gradients, score whole sequence with DMD real/fake models, then backprop per chunk: memory scales with chunk, not sequence. Citation: §4.3, pp. 7-8; §5.5, p. 12 (arXiv:2608.06009).

## On a complete written proof of the Generalized Riemann Hypothesis for Dirichlet L-Functions

Baiying Liu (2026). arXiv:2611.38136 · paperId `riemann-grh` · 10 concepts

> CLAIMED proof, 698 pp., following Sernau's arrangement of Alpoege's construction; NOT peer-reviewed. Scenes caption this and draw deep machinery as schematics of stated bounds/identities.

1. **Generalized Riemann hypothesis for Dirichlet L-functions** (`concept-riemann-grh-statement`) — For every modulus q and character χ, L(s,χ) has no zero with Re(s)>½ (pole at s=1 allowed), so every zero in the strip lies on Re(s)=½. Citation: Theorem 1.1, §1 Introduction, p.11 (arXiv:2611.38136).
2. **One-sided weighted prime-remainder estimate** (`concept-riemann-prime-remainder-bound`) — GRH is reduced to a one-sided bound on a Λ-weighted prime remainder over n≡1 mod q₀=18480q: R(x) must stay below C·x^(−½+δ), however far it dips below. Citation: §1, p.11; remainder defined §2.1, p.13 (arXiv:2611.38136).
3. **One-sided Mellin-transform zero criterion** (`concept-riemann-mellin-criterion`) — If twists are zero-free in β≤Re(s)≤1, |Im(s)|≤H₀ and R(x)≤x^(β−1), positivity of the Mellin transform of h(x)=x^(β−1)−R(x) forbids any untwisted zero with Re(ρ)>β. Citation: Lemma 46.1, §46.1, pp.625–626; setup §2.1, pp.13–14 (arXiv:2611.38136).
4. **Twist selection by a prime d in a prescribed class** (`concept-riemann-quadratic-twist`) — A prime d≡q₀/2−1 (mod q₀) defines χ_d(n)=(n/d); the weight 1−χ_d(n)∈{0,1,2} kills residue squares, and d is chosen so all twists are zero-free in the rectangle. Citation: §1, p.11; §2.1, p.13; twist choice §46.2, p.627 (arXiv:2611.38136).
5. **Upper vs lower Gram-determinant (covolume) comparison** (`concept-riemann-covolume-sandwich`) — The same automorphic family gets an upper covolume bound Cov(y)≤n(A−mR+L) and a lower bound D(A−3L)≤…; squeezing them forces mR small, hence the prime-remainder bound. Citation: §1 Parts III+V, p.12; estimate §45, p.624 (arXiv:2611.38136).
6. **Large span of translates from moment bounds** (`concept-riemann-translated-span`) — Diagonal and mixed orbital moments let one choose translates whose span has dimension n≥(1−4/b²)D — nearly all of the projected target V of dimension D. Citation: §1 Part II, p.12; selection §16.2, p.197 (arXiv:2611.38136).
7. **Consecutive theta lifts identified by a seesaw identity** (`concept-riemann-theta-seesaw`) — A chain of m theta lifts climbs unitary groups of growing rank; the measured seesaw (Siegel–Weil) identifies lifts of the translated images so norms can be compared. Citation: §1 Part III, p.12; seesaw §17.3, p.206; ranks §2.2, p.14 (arXiv:2611.38136).
8. **Diagonal/mixed moment bounds and Schur's test** (`concept-riemann-orbital-moments`) — Orbital integrals bound the Gram matrix of translates: diagonal entries are large, off-diagonal correlations are controlled, and Schur's test turns row sums into an operator-norm bound. Citation: §9, p.73 (diagonal §9.2, mixed §9.3); Schur §15, p.177 (arXiv:2611.38136).
9. **Selmer/cocycle length bounds via Galois representations** (`concept-riemann-selmer-bounds`) — Hecke systems give Galois representations whose Selmer cocycle modules have lengths bounded polynomially in the twist — the arithmetic control that lets Part V pick one good twist. Citation: §1 Part IV, p.12; §24, p.297; §25, p.310; crystalline §29.1, p.339 (arXiv:2611.38136).
10. **Product formula over places balancing determinant factors** (`concept-riemann-product-formula`) — Determinant factors are estimated place by place (finite, ramified, complex embeddings); the product formula — local log-heights summing to zero — glues them into the global lower bound. Citation: §23, p.294; applied §1 Part V, p.12 and §45, p.624 (arXiv:2611.38136).

## Qwen4-35B-A3B on One H100: A Deployment-Centric Analysis of a Hybrid Linear/Sparse-Attention Mixture-of-Experts Model

Yadav, Kumar, Zhao (2026). arXiv:2612.17856 · paperId `qwen4-35b-a3b` · 10 concepts

> Measurement study on one H100 NVL; numbers cited per concept, curves between measured endpoints are schematic interpolations.

1. **Host-offloaded n-gram embedding table** (`concept-qwen-host-ngram-table`) — Only 39.7 GB of the 60.2 GB FP8 checkpoint sits on the GPU; the 20.5 GB n-gram table (16 rows read per token) stays in pinned host memory at no measurable cost, leaving a 49.9 GiB KV/state pool. Citation: Abstract; §2, p.2; §5.1 Table 1, p.6; ablation §5.5, p.9 (arXiv:2612.17856).
2. **Two-part per-sequence memory and its crossover** (`concept-qwen-state-vs-kv-crossover`) — Each sequence pays a fixed 60 MiB FP32 Gated-DeltaNet state plus only ~5.9 KiB/token of QSA KV (NVFP4): short requests are state-bound, long ones KV-bound, crossing near 10K tokens. Citation: §2, p.2; §5.1, p.6 (5.9 MiB/1K tokens NVFP4, 20.3 BF16) (arXiv:2612.17856).
3. **Block-sparse attention selection by a lightweight indexer** (`concept-qwen-qsa-indexer-selection`) — In the 10 QSA layers an MQA indexer scores 4-token blocks and selects up to 512 blocks (2,048 tokens) per query, so attention reads stay bounded however long the context grows. Citation: §2, p.2; consequence §5.5, p.9 and §5.6, p.10 (arXiv:2612.17856).
4. **Speculative draft depth vs accepted length** (`concept-qwen-mtp-draft-depth`) — On vLLM/W-chat, two MTP draft tokens match or beat the recipe's three at every concurrency (356 vs 355 tok/s single-user; 4,103 vs 4,050 at c=64): the third draft buys nothing on this GPU. Citation: §5.5 + Table 4, pp.9–10; Figure 2, p.10 (arXiv:2612.17856).
5. **Speculative decoding payoff flips with load and workload** (`concept-qwen-mtp-load-flip`) — MTP raises single-user speed 15–88% on three engines, but at c=64 on fixed-length traffic it lowers vLLM throughput 15% (rejected drafts are wasted work) while still adding 23% on conversational traffic. Citation: §5.4 + Table 3, pp.8–9 (arXiv:2612.17856).
6. **NVFP4/FP8/BF16 KV cache: capacity vs throughput tradeoff** (`concept-qwen-kv-precision-capacity`) — Decode throughput barely moves with KV precision (only 10 QSA layers cache, ≤2,048 tokens read), but the same 49.9 GiB pool holds 3.01M tokens in NVFP4 vs 1.41M in BF16; NVFP4 prefill is 5–9% slower. Citation: §5.5, p.9; pool sizes Table 2, p.7; prefill §5.6, p.10 (arXiv:2612.17856).
7. **Hybrid prefix caching with recurrent-state checkpoints** (`concept-qwen-prefix-caching`) — With an 8,192-token shared prefix, prefix caching lifts vLLM from 800 to 1,987 tok/s at c=64 (TTFT 1,265→370 ms) — the largest single-setting effect — and costs ≤1% when it cannot hit. Citation: §5.5, p.9 (arXiv:2612.17856).
8. **Long-context decode invariance from bounded reads + fixed state** (`concept-qwen-flat-decode-long-context`) — Single-request decode TPOT stays 3.2–4.1 ms from 4K to 256K prompts (fixed GDN state, bounded QSA reads); latency is all prefill, TTFT reaching 9.0 s at 256K with NVFP4 KV. Citation: §5.6 + Figure 3, pp.10–11 (arXiv:2612.17856).
9. **Power-bound throughput and energy per million tokens** (`concept-qwen-power-energy-per-token`) — At c=64 the GPU sits at its 400 W cap (≥90% of samples, mean ≥359 W), and batching collapses energy from 269 to 27 Wh per million output tokens between c=1 and c=64 (vLLM+MTP, W-chat). Citation: §5.7 + Figure 4, p.11 (arXiv:2612.17856).
10. **Engine admission limits vs KV-pool capacity** (`concept-qwen-admission-vs-memory`) — SGLang+MTP admits at most 48 requests, but its 1.26M-token BF16 pool holds only ~38 prompts of 32K — so short prompts are admission-bound and long ones memory-bound; TokenSpeed's 80-sequence cap binds at both lengths. Citation: §5.2, pp.6–7; Table 2, p.7 (arXiv:2612.17856).
