# Concept catalog: Attention + Scaling Laws

Stream A of the Manimize paper-concepts wave. Each entry is an original,
interactive Template (deterministic, one meaningful slider, KaTeX labels,
8s loop) in `packages/templates/src/concepts/attention.ts` / `scaling.ts`,
exported as `attentionConcepts` / `scalingConcepts` (`readonly ConceptViz[]`).
Machine-readable copy: `attention-scaling.json` (same fields). Citations are
section + printed page in the arXiv PDFs (`research/papers/1706.03762.pdf`,
`research/papers/2001.08361.pdf`). No figures or paper text are copied; toy
weights/constants are the papers' published hyperparameters/fits, labeled
illustrative in-scene where hand-chosen.

## Attention Is All You Need (Vaswani et al., 2017) — arXiv:1706.03762

### Scaled dot-product attention (`concept-attention-scaled-dot-product-attention`)

- **Citation:** §3.2.1, p. 4
- **Explanation:** Dividing query-key logits by sqrt(d_k) keeps softmax gradients alive as dimension grows.
- **Viz design:** Two softmax bar rows (unscaled vs scaled) as log2 d_k slider grows; highlight cycles keys. Unscaled saturates one-hot, scaled stays stable.
- **Slider:** log2 d_k (logDk: 2..8, default 6)

### Multi-head attention subspaces (`concept-attention-multi-head-attention-subspaces`)

- **Citation:** §3.2.2, pp. 4-5
- **Explanation:** h parallel heads attend in different learned subspaces; each head uses d_k = d_model/h.
- **Viz design:** Heatmap grid with one row per head (h slider 1-16), each row a different attention pattern over 8 tokens; cycling row highlight; d_k=512/h readout.
- **Slider:** Heads h (heads: 1..16, default 8)

### Causal masking in the decoder (`concept-attention-causal-masking-in-the-decoder`)

- **Citation:** §3.2.3, p. 5
- **Explanation:** Future positions are set to -infinity before softmax, so position i sees only outputs < i.
- **Viz design:** 8x8 attention heatmap with red masked future triangle; query-position slider outlines the active row, scan column animates.
- **Slider:** Query position (query: 0..7, default 4)

### Encoder-decoder cross-attention (`concept-attention-encoder-decoder-cross-attention`)

- **Citation:** §3.2.3, p. 5
- **Explanation:** Decoder queries attend over encoder memory keys/values: every output position reads all inputs.
- **Viz design:** Encoder token boxes on top, decoder query box below; weighted flow lines (width/opacity = alpha) plus weight bars; decoder-step slider moves the query.
- **Slider:** Decoder step (step: 0..5, default 2)

### Residual connections and layer norm (`concept-attention-residual-connections-and-layer-norm`)

- **Citation:** §3.1, p. 3
- **Explanation:** Each sub-layer outputs LayerNorm(x + Sublayer(x)); all streams keep dimension d_model = 512.
- **Viz design:** Three signed bar rows x, x+F(x), LayerNorm(...) with sublayer-gain slider; N=6 layer stack highlights in sequence.
- **Slider:** Sublayer gain (gain: 0..2, default 1)

### Position-wise feed-forward network (`concept-attention-position-wise-feed-forward-network`)

- **Citation:** §3.3, p. 5
- **Explanation:** The same two-layer ReLU network (512 -> 2048 -> 512) is applied to each position separately.
- **Viz design:** Token row plus input/hidden(ReLU)/output bar rows (512-2048-512); position slider changes activations, highlight cycles positions showing shared weights.
- **Slider:** Position (pos: 0..7, default 3)

### Sinusoidal positional encoding (`concept-attention-sinusoidal-positional-encoding`)

- **Citation:** §3.5, p. 6
- **Explanation:** Sine/cosine encodings across geometric wavelengths inject order without recurrence or convolution.
- **Viz design:** Sinusoid curves at three frequencies over position, marker at slider position, sweep line, and PE vector bars for that position.
- **Slider:** Position pos (pos: 0..63, default 12)

### Tied embeddings and output softmax (`concept-attention-tied-embeddings-and-output-softmax`)

- **Citation:** §3.4, p. 5
- **Explanation:** One weight matrix serves input embedding and pre-softmax projection; embeddings scale by sqrt(d_model).
- **Viz design:** Shared-matrix boxes (embedding W / output W^T) joined by a tie line; embedding bars before/after sqrt(d_model) scaling, d_model slider, token cycles.
- **Slider:** log2 d_model (logD: 6..10, default 9)

### Constant path length self-attention (`concept-attention-constant-path-length-self-attention`)

- **Citation:** §4, Table 1, p. 6
- **Explanation:** Self-attention connects any two positions in O(1) steps; recurrence needs O(n), convolution O(log_k n).
- **Viz design:** Log-log path-length curves: self-attention flat O(1), convolution O(log_k n), recurrent O(n); sequence-length slider marker.
- **Slider:** log2 sequence length n (logN: 3..10, default 7)

### Warmup then inverse-square-root schedule (`concept-attention-warmup-then-inverse-square-root-schedule`)

- **Citation:** §5.3, p. 7
- **Explanation:** Adam learning rate rises linearly for warmup_steps, then decays as 1/sqrt(step).
- **Viz design:** Learning-rate curve vs log step: linear warmup to peak at warmup_steps slider, then inverse-square-root decay; sweep dot traces training.
- **Slider:** log10 warmup steps (logWarmup: 2..4.6, default 3.6)

## Scaling Laws for Neural Language Models (Kaplan et al., 2020) — arXiv:2001.08361

### Power law in model size (`concept-scaling-power-law-in-model-size`)

- **Citation:** §1.2, Eq. (1.1), p. 4
- **Explanation:** Loss falls as a smooth power law in non-embedding parameters N; doubling N multiplies loss by about 0.95.
- **Viz design:** Log-log L(N) straight line with N slider marker, sweep dot, and shape-variant dots collapsing onto the line; doubling readout x0.95.
- **Slider:** log10 N (non-embedding params) (logN: 3..10, default 7)

### Power law in dataset size (`concept-scaling-power-law-in-dataset-size`)

- **Citation:** §1.2, Eq. (1.2), p. 4; §3.3, p. 9
- **Explanation:** With early stopping, loss falls as a power law in dataset tokens D when the model is large enough.
- **Viz design:** Log-log L(D) curve with dataset-subset dots (early stopping) highlighted in sequence; D slider marker.
- **Slider:** log10 D (dataset tokens) (logD: 6..11, default 9)

### Power law in compute budget (`concept-scaling-power-law-in-compute-budget`)

- **Citation:** §1.2, Eq. (1.3), p. 4
- **Explanation:** Optimally allocated compute Cmin buys loss as a power law; most training runs sit above the frontier.
- **Viz design:** Compute-efficient frontier L(Cmin) curve with suboptimal runs as red dots above it; Cmin slider marker.
- **Slider:** log10 Cmin (PF-days) (logC: -3..3, default 0)

### Joint loss and overfitting (`concept-scaling-joint-loss-and-overfitting`)

- **Citation:** §1.2, Eq. (1.5), p. 5; §4, pp. 10-11
- **Explanation:** L(N, D) plateaus when either factor is held fixed; scaling N by 8x needs only about 5x more data.
- **Viz design:** Family of L(N,D) curves for D/10, D, 10D (D slider) plateauing from overfitting/data bottleneck; sweep dot on middle curve.
- **Slider:** log10 D (dataset tokens) (logD: 7..11, default 9)

### Shape independence at fixed size (`concept-scaling-shape-independence-at-fixed-size`)

- **Citation:** §3.1, Fig. 5, p. 8
- **Explanation:** At fixed non-embedding parameter count, depth/width/heads change loss by only a few percent.
- **Viz design:** Near-flat loss vs depth/width curve at fixed N plus a morphing layer stack (taller/narrower, same parameter area).
- **Slider:** log2 depth/width ratio (logRatio: -2..2, default 0)

### Larger models are more sample efficient (`concept-scaling-larger-models-are-more-sample-efficient`)

- **Citation:** §1.1, Fig. 2, pp. 3-4
- **Explanation:** Bigger models reach a target loss with far fewer tokens and optimization steps than small ones.
- **Viz design:** Training curves for N/10, N, 10N vs tokens with dashed target loss; crossing dots show larger models need fewer tokens; reveal animation.
- **Slider:** log10 N (middle model) (logN: 5..9, default 7)

### Critical batch size (`concept-scaling-critical-batch-size`)

- **Citation:** §5.1, Eq. (1.4), pp. 5, 12
- **Explanation:** The ideal batch size depends only on the loss: Bcrit roughly doubles for every 13% drop in loss.
- **Viz design:** Log Bcrit vs loss curve (slope -4.8) with target-loss slider marker and readout; notes on parallelism vs compute waste.
- **Slider:** Target loss L (loss: 1.6..4, default 2.5)

### Universal learning curves (`concept-scaling-universal-learning-curves`)

- **Citation:** §5, Eq. (1.6)/(5.6), pp. 5, 13
- **Explanation:** Training curves follow a predictable power law in steps, so early loss extrapolates to much longer training.
- **Viz design:** Learning curves for three model sizes: solid observed segment revealing over time, dashed power-law extrapolation; Smin slider marker.
- **Slider:** log10 Smin (steps at Bcrit) (logS: 3..6, default 4)

### Optimal compute allocation (`concept-scaling-optimal-compute-allocation`)

- **Citation:** §6, Eqs. (1.7)-(1.8)/(6.1)-(6.2), pp. 5, 14-15
- **Explanation:** Spend extra compute mostly on a larger model, stop far short of convergence: N grows as C^0.73, steps as C^0.03.
- **Viz design:** Growth bars for N/B/S/D under compute growth slider (exponents 0.73/0.24/0.03/0.27) with stop-short-of-convergence banner.
- **Slider:** log10 Cmin growth (x10^n) (logC: 0..6, default 3)

### Transfer with a constant offset (`concept-scaling-transfer-with-a-constant-offset`)

- **Citation:** §3.2.2, Fig. 8, pp. 9-10
- **Explanation:** Loss on other distributions improves in parallel with training loss, paying a roughly constant penalty.
- **Viz design:** Parallel loss-vs-N curves for training/near/far distributions with constant vertical gap framed at slider N.
- **Slider:** log10 N (logN: 4..10, default 7)

## Verification

- `attention-scaling.test.ts`: 102 tests — catalog shape/unique ids,
  slider well-formedness + scene actually changes with slider, param
  resolution/clamping, valid deterministic IR at t=0/mid/end, animation over
  time, junk-param survival, KaTeX labels tracking the slider.
