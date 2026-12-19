# Concepts stream D — DeepSeek-R1 + Wan-Animate-2

20 distinct visualizable concepts, 10 per paper, each implemented as an original
`defineTemplate` template (deterministic, at least one slider, KaTeX labels).
Mined locally from the PDFs in `research/papers/` (DeepSeek-R1 arXiv:2501.12948,
86 pp.; Wan-Animate-2 arXiv:2608.06009, 14 pp./36MB, text extraction only).
No paper figures, frames, or prose are reproduced; diagrams and curves are
original, using only the papers' mechanisms and reported numbers. Page numbers
are PDF pages (the papers' printed pagination matches).

Code: `packages/templates/src/concepts/deepseek.ts` (exports `ConceptViz` type,
`deepseekConcepts`, and the shared `makeViz`/scene primitives) and
`packages/templates/src/concepts/wan.ts` (exports `wanConcepts`). Each entry is
`{id, paperId, arxiv, title, concept, explanation, citation, template}` with
ids `concept-deepseek-*` / `concept-wan-*`; `title` is per-concept
(`<concept> · <paper>`), `template.id === id`, and `template.title === title`.
Machine-readable mirror: `docs/concepts/deepseek-wan.json`, whose per-concept
fields are asserted against the code by `deepseek-wan.test.ts` (this Markdown
file is generated from the same data).

Integration notes for the coordinator: this stream intentionally does not touch
the template index/router. Register `deepseekConcepts`/`wanConcepts` (or their
`.template`s) wherever concept streams A-C land. Both concept files carry a
file-level `oxlint-disable max-lines` with justification, mirroring the existing
`paper-*.ts` max-lines exemptions in `.oxlintrc.json`; move them into that
override list at integration if preferred and drop the inline disables.

## DeepSeek-R1 (arXiv:2501.12948)

### 1. Group-relative advantage, no critic

- **ID:** `concept-deepseek-grpo-advantage` · **Citation:** §2.1, p. 3 · arXiv:2501.12948
- **Explanation:** Each response's advantage is its reward's z-score within the sampled group, so the group mean replaces a learned value network.
- **Viz design:** Reward dots on a 0..1 strip with dashed group-mean line; below, diverging green/red advantage bars (z-scores) reveal over time. Slider: group size G recomputes mean/std live.
- **Sliders:** Group size G (4..16, default 8)

### 2. Verifiable rule rewards, no neural reward model

- **ID:** `concept-deepseek-rule-rewards` · **Citation:** §2.2, pp. 3-4 · arXiv:2501.12948
- **Explanation:** Accuracy is checked by rules (boxed answer, compiler tests) plus a format reward for think/answer tags, avoiding reward-model hacking.
- **Viz design:** 12 response cards in a 4x3 grid, each marked answer pass/fail and think-tag pass/fail with a stacked reward bar. Slider: format-reward weight rescales every card's total.
- **Sliders:** Format reward weight (0..1, default 0.5)

### 3. Emergent length and the aha moment

- **ID:** `concept-deepseek-aha-moment` · **Citation:** §2.3, pp. 4-5, Fig. 1 · arXiv:2501.12948
- **Explanation:** Pure RL makes responses grow from hundreds to thousands of tokens and self-reflection ('wait, reevaluate') emerges untaught.
- **Viz design:** Dual training curves (AIME pass@1 green, response length purple dashed) revealed over the timeline, with a step marker and a 'Wait. Let me reevaluate...' annotation past the midpoint. Slider: RL steps.
- **Sliders:** RL training steps (0..10400, default 6000)

### 4. Cold start, then alternating SFT and RL

- **ID:** `concept-deepseek-multi-stage-pipeline` · **Citation:** §3, p. 6, Fig. 2 · arXiv:2501.12948
- **Explanation:** R1 fixes R1-Zero's readability with cold-start SFT, RL, rejection-sampling SFT, then a second RL for helpfulness and safety.
- **Viz design:** Five stage boxes in a chain (cold-start SFT, RL, rejection+SFT, RL, R1); completed stages green, current stage highlighted and enlarged with its Dev checkpoint label. Slider: pipeline stage.
- **Sliders:** Pipeline stage (0..4, default 2)

### 5. Language-consistency reward

- **ID:** `concept-deepseek-language-consistency` · **Citation:** §3.2.1, pp. 7-8 · arXiv:2501.12948
- **Explanation:** Rewarding the fraction of chain-of-thought words in the target language cures English/Chinese mixing at a slight performance cost.
- **Viz design:** 28 token tiles colored target-language (blue) vs mixed-in (orange) above a consistency-fraction bar, plus a dashed benchmark trade-off curve. Slider: language-reward weight.
- **Sliders:** Language reward weight (0..1, default 0.5)

### 6. Rejection sampling builds the 800k SFT set

- **ID:** `concept-deepseek-rejection-sampling` · **Citation:** §B.3.3, p. 26 · arXiv:2501.12948
- **Explanation:** Sample many trajectories per prompt, keep only verified-correct, readable ones: about 600k reasoning plus 200k non-reasoning samples.
- **Viz design:** Fan of sampled trajectories from a prompt box to keep/drop verdicts, feeding an 800k SFT dataset box that grows over time. Slider: samples per prompt.
- **Sliders:** Samples per prompt (1..16, default 8)

### 7. Distilling R1 into small students

- **ID:** `concept-deepseek-distillation` · **Citation:** §F, pp. 60-61, Table 15 · arXiv:2501.12948
- **Explanation:** SFT on R1's 800k trajectories transfers reasoning to 1.5B-70B open models, beating RL-from-scratch at small scale.
- **Viz design:** AIME pass@1 vs student size on a log axis using Table 15 points (1.5B..70B), dashed teacher line at 79.8, pink interpolated marker. Slider: student size in B params.
- **Sliders:** Student size (B params) (1.5..70, default 14)

### 8. Reward hacking caps reward-model training

- **ID:** `concept-deepseek-reward-hacking` · **Citation:** §B.5, p. 35; §3.2.2, p. 8 · arXiv:2501.12948
- **Explanation:** A biased helpfulness reward model gets gamed: its score climbs while true reasoning performance falls, so preference RL runs only briefly.
- **Viz design:** Reward-model score (orange, climbing) vs true performance (green, rising then falling) with a red hacking region and step marker. Slider: preference-RL steps.
- **Sliders:** Preference-RL steps (0..1700, default 900)

### 9. Self-consistency: majority vote over samples

- **ID:** `concept-deepseek-self-consistency` · **Citation:** §2.3, p. 5; §E, p. 60 · arXiv:2501.12948
- **Explanation:** Voting over many sampled chains lifts AIME from 79.8 pass@1 to 86.7, complementing one long chain (pass@64 reaches 90.0).
- **Viz design:** Vote-count bars for four candidate answers (majority green) with live accuracy estimate from pass@1 79.8 toward cons@64 86.7. Slider: sample count k.
- **Sliders:** Samples k (1..64, default 16)

### 10. Why PRM and MCTS did not scale here

- **ID:** `concept-deepseek-prm-mcts-limits` · **Citation:** §G.2, pp. 63-64 · arXiv:2501.12948
- **Explanation:** Process reward models need ill-defined step labels and invite hacking; MCTS over tokens explodes combinatorially and traps in local optima.
- **Viz design:** Search tree levels as dot rows growing by branching factor (capped visually, true counts labeled), beside PRM/MCTS failure notes. Slider: branching factor; depth-4 node count in the TeX label.
- **Sliders:** Branching factor (2..8, default 4)

## Wan-Animate-2 (arXiv:2608.06009)

### 1. Three paradigms, three failure modes

- **ID:** `concept-wan-three-paradigms` · **Citation:** §1, pp. 2-3 · arXiv:2608.06009
- **Explanation:** Explicit skeletons suffer extraction errors and identity drift, implicit latents lose fine dynamics to compression, in-context attention costs quadratically.
- **Viz design:** Three paradigm cards (explicit/implicit/in-context) with failure modes, above quadratic ICL vs linear sparse-ref cost curves. Slider: sequence frames.
- **Sliders:** Sequence frames (8..128, default 48)

### 2. Dual-branch DiT: clean reference, noisy latent

- **ID:** `concept-wan-dual-branch-dit` · **Citation:** §3.2, p. 4 · arXiv:2608.06009
- **Explanation:** Reference and latent streams share QKV projections but the reference branch is anchored at t=0, so motion guidance stays noise-free.
- **Viz design:** Two branch panels: noisy latent (purple scatter, density by t) vs clean reference pose lines (green), shared QKV box center, K/V arrow, separate prompt labels. Slider: diffusion timestep t.
- **Sliders:** Diffusion timestep t (0..1, default 0.6)

### 3. Time-Align RoPE synchronizes the branches

- **ID:** `concept-wan-time-align-rope` · **Citation:** §3.3, p. 5 · arXiv:2608.06009
- **Explanation:** Frame-wise token concatenation before RoPE, plus a spatial offset of Ht*Wt for reference tokens, removes positional ambiguity across resolutions.
- **Viz design:** Reference and latent token strips (16 frames) with the selected frame pair highlighted and linked, plus a rotating RoPE phasor dial. Slider: frame index.
- **Sliders:** Frame index (0..15, default 6)

### 4. Sparse-Ref Attention: attend only to your frame

- **ID:** `concept-wan-sparse-ref-attention` · **Citation:** §3.4, pp. 5-6 · arXiv:2608.06009
- **Explanation:** Each latent token attends only to its temporally aligned reference tokens, cutting cross-branch attention from O(Nr*Nl) to O(Nl).
- **Viz design:** Attention matrix with faint full grid and bright temporally-aligned diagonal; pair-count bars compare O(N^2) vs O(N). Slider: frames/tokens per branch.
- **Sliders:** Frames (tokens per branch) (4..16, default 10)

### 5. Viewpoint LoRA: camera control by text

- **ID:** `concept-wan-viewpoint-lora` · **Citation:** §3.5, p. 6 · arXiv:2608.06009
- **Explanation:** Low-rank adapters on cross-attention map discretized azimuth/elevation phrases to camera moves, decoupling viewpoint from the driving video.
- **Viz design:** Top-down orbit ring with camera positioned by azimuth around the character, generated text prompt card, frozen base + LoRA delta boxes. Sliders: azimuth and elevation.
- **Sliders:** Azimuth (deg) (-180..180, default 60); Elevation (deg) (-45..60, default 15)

### 6. Synthetic paired data, three-way filtering

- **ID:** `concept-wan-paired-data-filtering` · **Citation:** §2.1, pp. 3-4 · arXiv:2608.06009
- **Explanation:** Wan-Animate synthesizes aligned character pairs at scale; samples must pass quality, motion, and identity-consistency thresholds to train.
- **Viz design:** 24 synthesized-pair dots kept (green) or dropped (red) by the threshold, with per-dimension pass-rate bars for quality/motion/identity. Slider: filter threshold.
- **Sliders:** Filter threshold (0..1, default 0.55)

### 7. Unreal multi-view data: 12 x 4 labeled cameras

- **ID:** `concept-wan-multiview-synthetic-data` · **Citation:** §2.2, p. 4 · arXiv:2608.06009
- **Explanation:** Synthetic renders cover 12 azimuths by 4 elevations with text labels like 'right 60-degree view', supervising the Viewpoint LoRA.
- **Viz design:** 12x4 viewpoint grid with the selected camera cell highlighted and its generated text label ('right 60-degree view, raised angle'). Sliders: azimuth and elevation indices.
- **Sliders:** Azimuth index (0..11, default 2); Elevation index (0..3, default 2)

### 8. Teacher forcing turns diffusion causal

- **ID:** `concept-wan-teacher-forcing-chunks` · **Citation:** §4.2, pp. 6-7 · arXiv:2608.06009
- **Explanation:** Latents split into temporal chunks; the noisy current chunk attends to clean past chunks and itself, never the future, enabling streaming.
- **Viz design:** 6x6 causal attention mask over chunks: green clean past, yellow current noisy chunk attending past+self, red/grey masked future. Slider: current chunk.
- **Sliders:** Current chunk (0..5, default 3)

### 9. Error buffer fights exposure bias

- **ID:** `concept-wan-error-buffer` · **Citation:** §4.2, p. 7 · arXiv:2608.06009
- **Explanation:** Training on clean context but inferring on own imperfect predictions accumulates drift; injecting recorded residuals into context builds robustness.
- **Viz design:** Generation quality vs autoregressive chunks with buffer (green, stable) vs without (red, drifting), context tiles showing clean latent plus recorded residual. Slider: error magnitude.
- **Sliders:** Prediction error magnitude (0..1, default 0.5)

### 10. Self-Forcing with chunk-wise backpropagation

- **ID:** `concept-wan-self-forcing-chunk-backprop` · **Citation:** §4.3, pp. 7-8; §5.5, p. 12 · arXiv:2608.06009
- **Explanation:** Roll out without gradients, score whole sequence with DMD real/fake models, then backprop per chunk: memory scales with chunk, not sequence.
- **Viz design:** Three phase boxes (rollout, DMD scoring, per-chunk backprop) above naive sequence-proportional vs chunk-proportional memory curves. Slider: chunks in sequence.
- **Sliders:** Chunks in sequence (2..32, default 16)
