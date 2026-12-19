# Paper concepts: LoRA + Mamba

Twenty distinct visualizable concepts mined from the local PDFs
(`research/papers/2106.09685.pdf`, `research/papers/2312.00752.pdf`), ten per paper.
Each concept is an original deterministic `Template` (see
`packages/templates/src/concepts/lora.ts` / `mamba.ts`, exported as
`loraConcepts` / `mambaConcepts: ConceptViz[]`); no paper figures are reproduced.
Page numbers are PDF pages of the local copies. Machine-readable copy:
`docs/concepts/lora-mamba.json`. Not yet wired into the template registry/router
(integrator step).

## LoRA (arXiv:2106.09685)

| # | Concept | Citation | Template id | Slider |
|---|---|---|---|---|
| 1 | Low intrinsic rank | §1, p. 2; §4.1, p. 4 | `concept-lora-intrinsic-rank` | Rank r |
| 2 | Low-rank update ΔW = BA | §4.1, p. 4, Eq. (3) | `concept-lora-low-rank-update` | Matrix size d |
| 3 | Initialization and α/r scaling | §4.1, p. 4 | `concept-lora-alpha-scaling-init` | Alpha α |
| 4 | Merge into W, no added latency | §3–§4.1, pp. 3–5, Table 1 p. 4 | `concept-lora-merge-no-latency` | Batch size |
| 5 | Shared base, task switching | §1, p. 2; §4.2, p. 5 | `concept-lora-task-switching` | Tasks |
| 6 | Training memory savings | §4.2, p. 5 | `concept-lora-optimizer-vram` | Rank r |
| 7 | Which matrices to adapt | §7.1, p. 10, Table 5 | `concept-lora-which-matrices` | Matrix types adapted |
| 8 | Optimal rank saturates early | §7.2, p. 10, Table 6 | `concept-lora-rank-saturation` | log2 rank |
| 9 | Subspace similarity across ranks | §7.2, p. 11, Fig. 3, Eq. (4) | `concept-lora-subspace-overlap` | Top directions i |
| 10 | Amplification of non-top directions | §7.3, p. 12, Table 7 | `concept-lora-amplification` | Rank r |

### 1. Intrinsic rank of adaptation — `concept-lora-intrinsic-rank`

- **Concept:** Low intrinsic rank
- **Citation:** §1, p. 2; §4.1, p. 4 (arXiv:2106.09685)
- **Explanation:** Weight changes during adaptation may live in a far lower-dimensional subspace than the full weight space.
- **Viz design:** Point cloud of updates collapses onto a green low-rank subspace line as t advances; orange residual-by-direction bars decay faster as rank r grows.

### 2. Frozen W0 plus BA update — `concept-lora-low-rank-update`

- **Concept:** Low-rank update ΔW = BA
- **Citation:** §4.1, p. 4, Eq. (3) (arXiv:2106.09685)
- **Explanation:** Freeze pretrained W0 and train only B (d×r) and A (r×k), so the update ΔW=BA has rank at most r.
- **Viz design:** Frozen grey W0 grid + thin blue B and green A grids = purple ΔW grid; footer counts 2dr vs d² as d slider moves.

### 3. Zero-start init and α/r scaling — `concept-lora-alpha-scaling-init`

- **Concept:** Initialization and α/r scaling
- **Citation:** §4.1, p. 4 (arXiv:2106.09685)
- **Explanation:** A starts random Gaussian and B starts at zero so ΔW=0 initially; ΔW x is scaled by α/r to ease retuning across r.
- **Viz design:** Random-looking A bars beside B bars that grow from zero over t; purple ‖ΔW‖ growth curve steepens with α (scale α/r).

### 4. Merging removes inference latency — `concept-lora-merge-no-latency`

- **Concept:** Merge into W, no added latency
- **Citation:** §3–§4.1, pp. 3–5, Table 1 p. 4 (arXiv:2106.09685)
- **Explanation:** At deployment W=W0+BA is stored as one matrix, unlike adapter layers that add sequential compute and latency.
- **Viz design:** Sequential adapter block stack vs one merged W0+BA block; latency bars use Table 1 AdapterH overhead for nearest batch size (1/16/32).

### 5. One base, many swappable LoRAs — `concept-lora-task-switching`

- **Concept:** Shared base, task switching
- **Citation:** §1, p. 2; §4.2, p. 5 (arXiv:2106.09685)
- **Explanation:** Share one frozen pretrained model and swap only small A/B modules per task, cutting storage and switching cost.
- **Viz design:** One shared W0 block with a grid of small A/B chips, highlighted chip swaps over t; storage bars contrast full copies vs shared+chips (log) as task count grows.

### 6. No optimizer state for frozen weights — `concept-lora-optimizer-vram`

- **Concept:** Training memory savings
- **Citation:** §4.2, p. 5 (arXiv:2106.09685)
- **Explanation:** Frozen weights need no gradients or Adam states, cutting GPT-3 training VRAM from 1.2TB to 350GB in the paper.
- **Viz design:** Stacked weights/grads/Adam bar for full fine-tuning (1.2TB) vs frozen weights + thin green A/B slice for LoRA (350GB); slice grows with r.

### 7. Adapt Wq and Wv, not one matrix deeply — `concept-lora-which-matrices`

- **Concept:** Which matrices to adapt
- **Citation:** §7.1, p. 10, Table 5 (arXiv:2106.09685)
- **Explanation:** At a fixed 18M-parameter budget, spreading LoRA over Wq and Wv beats putting all rank into a single matrix type.
- **Viz design:** Table 5 WikiSQL bars for Wq/Wk/Wv/Wo/WqWk/WqWv/all-four at fixed 18M budget; slider highlights best allocation for 1, 2, or 4 matrix types.

### 8. Rank one can already suffice — `concept-lora-rank-saturation`

- **Concept:** Optimal rank saturates early
- **Citation:** §7.2, p. 10, Table 6 (arXiv:2106.09685)
- **Explanation:** For Wq+Wv on WikiSQL/MultiNLI, accuracy is nearly flat from r=1 to r=64 while trainable parameters keep growing.
- **Viz design:** Flat green Table 6 accuracy line (r=1..64, log axis) against orange parameter count ∝ r; marker follows log2 r slider.

### 9. Top singular directions agree across r — `concept-lora-subspace-overlap`

- **Concept:** Subspace similarity across ranks
- **Citation:** §7.2, p. 11, Fig. 3, Eq. (4) (arXiv:2106.09685)
- **Explanation:** Normalized subspace similarity φ shows the top direction of r=8 and r=64 updates overlaps strongly; extra directions look like noise.
- **Viz design:** Purple φ(i,j) heatmap (schematic decay, top-left brightest) with yellow row highlight following top-directions slider i.

### 10. ΔW amplifies neglected directions — `concept-lora-amplification`

- **Concept:** Amplification of non-top directions
- **Citation:** §7.3, p. 12, Table 7 (arXiv:2106.09685)
- **Explanation:** ΔW correlates with W more than random directions but amplifies directions W barely uses — about 21.5× at r=4 for ΔWq.
- **Viz design:** Log-scale Frobenius bars from Table 7 (ΔW directions vs random vs W top directions), interpolated between r=4 and r=64 columns.

## Mamba (arXiv:2312.00752)

| # | Concept | Citation | Template id | Slider |
|---|---|---|---|---|
| 1 | Continuous-time SSM | §2, p. 3, Eq. (1) | `concept-mamba-continuous-ssm` | State dim N |
| 2 | Zero-order-hold discretization | §2, p. 3, Eq. (4) | `concept-mamba-discretization-zoh` | Step Δ |
| 3 | Recurrence ⇔ convolution (LTI) | §2, p. 3, Eqs. (2)–(3) | `concept-mamba-recurrence-vs-convolution` | Sequence length L |
| 4 | Structured (diagonal) A | §2, p. 4 | `concept-mamba-diagonal-state` | State dim N |
| 5 | Input-dependent (selective) SSM, S6 | §3.2, pp. 5–6, Alg. 2 | `concept-mamba-selection-mechanism` | Selectivity strength |
| 6 | Selective copying task | §3.1, p. 5; §4.1.1, p. 10 | `concept-mamba-selective-copying` | Distractor tokens |
| 7 | Induction heads / associative recall | §3.1, p. 5; §4.1.2, p. 10 | `concept-mamba-induction-heads` | log2 context length |
| 8 | Δ as generalized RNN gating | §3.5.1–§3.5.2, pp. 8–9, Thm. 1 | `concept-mamba-delta-gating` | Gate g (from Δ) |
| 9 | Simplified architecture (no attention/MLP) | §3.4, pp. 7–8, Fig. 3 | `concept-mamba-mamba-block` | Expansion E |
| 10 | Kernel fusion, parallel scan, recomputation | §3.3.2, p. 7; Fig. 1, p. 3 | `concept-mamba-selective-scan` | log2 sequence length |

### 1. Continuous state space system — `concept-mamba-continuous-ssm`

- **Concept:** Continuous-time SSM
- **Citation:** §2, p. 3, Eq. (1) (arXiv:2312.00752)
- **Explanation:** An SSM maps input x(t) to output y(t) through a latent state h(t) obeying h'=Ah+Bx, y=Ch.
- **Viz design:** Input waveform x(t) flows into animated green state bars h(t) (height scales with N) and out as smoothed y(t).

### 2. Discretization: Δ sets the step — `concept-mamba-discretization-zoh`

- **Concept:** Zero-order-hold discretization
- **Citation:** §2, p. 3, Eq. (4) (arXiv:2312.00752)
- **Explanation:** A step size Δ turns continuous (A,B) into discrete (Ā,B̄) via Ā=exp(ΔA), controlling memory decay per token.
- **Viz design:** Continuous decaying oscillation with sample dots whose spacing follows Δ; green Ā^k memory-decay bars flatten/sharpen with Δ.

### 3. One SSM, recurrence or convolution — `concept-mamba-recurrence-vs-convolution`

- **Concept:** Recurrence ⇔ convolution (LTI)
- **Citation:** §2, p. 3, Eqs. (2)–(3) (arXiv:2312.00752)
- **Explanation:** Time-invariant SSMs compute either as a step-by-step recurrence or as one global convolution with kernel K.
- **Viz design:** Top: h_t recurrence chain with travelling highlight (length from L). Bottom: decaying convolution kernel K bars; both labelled same y.

### 4. Diagonal A, D×N expanded state — `concept-mamba-diagonal-state`

- **Concept:** Structured (diagonal) A
- **Citation:** §2, p. 4 (arXiv:2312.00752)
- **Explanation:** With diagonal A each channel keeps an N-dim state, so the full hidden state is D×N — the efficiency bottleneck.
- **Viz design:** Blue A matrix grid with only the diagonal lit; five channel rows whose state bars widen with N, annotated O(BLDN) naive cost.

### 5. Selection: Δ, B, C depend on input — `concept-mamba-selection-mechanism`

- **Concept:** Input-dependent (selective) SSM, S6
- **Citation:** §3.2, pp. 5–6, Alg. 2 (arXiv:2312.00752)
- **Explanation:** Making Δ, B, C functions of the current token turns the LTI SSM time-varying, so it can focus on or ignore inputs.
- **Viz design:** Token row (relevant lit) with per-token orange Δ_t bars that flatten to the red LTI line as selectivity strength → 0; cursor sweeps tokens.

### 6. Selective copying needs content awareness — `concept-mamba-selective-copying`

- **Concept:** Selective copying task
- **Citation:** §3.1, p. 5; §4.1.1, p. 10 (arXiv:2312.00752)
- **Explanation:** Relevant tokens appear at random spacings among distractors; only a content-aware model can remember just those.
- **Viz design:** ●/○ token stream; relevant tokens fill green state slots over t, then reappear as purple output after the gap; distractor count slider.

### 7. Induction heads: recall from context — `concept-mamba-induction-heads`

- **Concept:** Induction heads / associative recall
- **Citation:** §3.1, p. 5; §4.1.2, p. 10 (arXiv:2312.00752)
- **Explanation:** Seeing A again should retrieve the B that followed A earlier; Mamba extrapolates this from 256 to 1M tokens.
- **Viz design:** Harry Potter … Harry ? token row with recall arrow to the earlier bigram and green answer; extrapolation bars 256 → ×16 → 1M by context slider.

### 8. Δ is a gate: focus or persist — `concept-mamba-delta-gating`

- **Concept:** Δ as generalized RNN gating
- **Citation:** §3.5.1–§3.5.2, pp. 8–9, Thm. 1 (arXiv:2312.00752)
- **Explanation:** Large Δ resets state toward the current input; small Δ persists state and ignores it — Theorem 1's gated-RNN form.
- **Viz design:** Two mixing bars (1−g)h_{t−1} vs g·x_t feeding h_t; gate slider trades persistence against reset, with boundary-reset note.

### 9. One homogeneous Mamba block — `concept-mamba-mamba-block`

- **Concept:** Simplified architecture (no attention/MLP)
- **Citation:** §3.4, pp. 7–8, Fig. 3 (arXiv:2312.00752)
- **Explanation:** The block merges H3-style SSM gating with the MLP: expand by E, conv+SSM branch gated by a SiLU branch, repeat.
- **Viz design:** Block diagram: linear projection splits into conv→selective-SSM branch and SiLU gate branch, multiplied and projected out; widths scale with expansion E.

### 10. Hardware-aware selective scan — `concept-mamba-selective-scan`

- **Concept:** Kernel fusion, parallel scan, recomputation
- **Citation:** §3.3.2, p. 7; Fig. 1, p. 3 (arXiv:2312.00752)
- **Explanation:** Keep the expanded state in fast SRAM, fuse the scan kernel, parallelize with a scan, and recompute states in backward.
- **Viz design:** Red HBM box exchanges only Δ,A,B,C and y with green SRAM box where discretize+scan+recompute happen; memory-traffic bars naive vs fused by sequence length.
