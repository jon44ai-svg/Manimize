# Concepts stream E — GRH/Riemann (2611.38136) + Qwen4-35B-A3B (2612.17856)

10 distinct visualizable concepts per paper, each implemented as an original
Manimize `Template` (defineTemplate, deterministic, ≥1 slider, texLabels) in
`packages/templates/src/concepts/riemann.ts` (`riemannConcepts`, plus the
shared `ConceptViz` type and builder kit) and
`packages/templates/src/concepts/qwen4.ts` (`qwenConcepts`).
Machine-readable copy: `riemann-qwen.json` (kept in sync by
`riemann-qwen.test.ts`). Not yet wired into the template registry/index —
that is the integrator's step.

## Mining method and honesty notes

- **Riemann (698 pp.)** mined by sampling, not cover-to-cover: abstract, full
  table of contents (Parts I–VI, §§1–47, Appendices A–E), §1 Introduction
  (Theorem 1.1, the prime-remainder reduction, Parts I–VI summary), §2.1–2.2
  (remainder/zero criterion, scales and ranks), and §46.1 (one-sided Mellin
  criterion, Lemma 46.1). Page numbers are the paper's printed pages.
  **Status: this is a claimed proof, not peer-reviewed** (it presents itself
  as a written account following Sernau's arrangement of Alpöge's
  construction, without reference to the Lean formalization). Every Riemann
  scene therefore carries the caption "CLAIMED complete GRH proof — not
  peer-reviewed. Schematic.", and the deep machinery (orbital integrals,
  theta lifts, Selmer bounds, covolume comparison) is drawn as a schematic
  of the *stated* bound/identity — the visualizations explain the shape of
  the argument, they do not verify it. Only the Legendre symbols in
  `concept-riemann-quadratic-twist` are computed exactly (with a toy prime
  d in place of the paper's d ≡ q₀/2−1 mod q₀).
- **Qwen4 (24 pp.)** read in full through §5.7 (abstract, background,
  methodology, results incl. Tables 1–4, Figures 1–4). Numbers in scenes are
  the paper's measured/analytic values; where a curve connects two measured
  endpoints (MTP load flip, energy/token, prefix-cache fraction) the scene
  and this doc say the interpolation is schematic. Concepts deliberately
  avoid duplicating the existing `paper-qwen4` POC scene (MoE routing,
  3:1 hybrid stack, 1M context) and instead mine the deployment findings.

## Riemann — Liu 2026, arXiv:2611.38136 (claimed, unreviewed)

| # | Concept (template id) | Citation | One-line explanation | Viz design |
|---|---|---|---|---|
| 1 | **Generalized Riemann hypothesis for Dirichlet L-functions** (`concept-riemann-grh-statement`) | Theorem 1.1, §1 Introduction, p.11 | For every modulus q and character χ, L(s,χ) has no zero with Re(s)>½ (pole at s=1 allowed), so every zero in the strip lies on Re(s)=½. | Critical strip with per-character zero columns lighting up on Re(s)=1/2; pole at s=1 marked. Slider: characters shown (1-6). |
| 2 | **One-sided weighted prime-remainder estimate** (`concept-riemann-prime-remainder-bound`) | §1, p.11; remainder defined §2.1, p.13 | GRH is reduced to a one-sided bound on a Λ-weighted prime remainder over n≡1 mod q₀=18480q: R(x) must stay below C·x^(−½+δ), however far it dips below. | Log-x plot: schematic oscillating remainder under the red ceiling C*x^(-1/2+delta). Slider: delta. One-sidedness annotated. |
| 3 | **One-sided Mellin-transform zero criterion** (`concept-riemann-mellin-criterion`) | Lemma 46.1, §46.1, pp.625–626; setup §2.1, pp.13–14 | If twists are zero-free in β≤Re(s)≤1, |Im(s)|≤H₀ and R(x)≤x^(β−1), positivity of the Mellin transform of h(x)=x^(β−1)−R(x) forbids any untwisted zero with Re(ρ)>β. | Strip + red exclusion rectangle beta<=Re<=1, |Im|<=H0; hypothetical zero rho crossed out over t. Slider: beta. |
| 4 | **Twist selection by a prime d in a prescribed class** (`concept-riemann-quadratic-twist`) | §1, p.11; §2.1, p.13; twist choice §46.2, p.627 | A prime d≡q₀/2−1 (mod q₀) defines χ_d(n)=(n/d); the weight 1−χ_d(n)∈{0,1,2} kills residue squares, and d is chosen so all twists are zero-free in the rectangle. | 48-cell grid of real Legendre symbols (n/d) computed live, colored by weight 1-chi in {0,1,2}. Slider: toy prime d. |
| 5 | **Upper vs lower Gram-determinant (covolume) comparison** (`concept-riemann-covolume-sandwich`) | §1 Parts III+V, p.12; estimate §45, p.624 | The same automorphic family gets an upper covolume bound Cov(y)≤n(A−mR+L) and a lower bound D(A−3L)≤…; squeezing them forces mR small, hence the prime-remainder bound. | Upper bound descending vs lower bound ascending in chain length m; yellow squeeze segment where they meet. Slider: error scale L. |
| 6 | **Large span of translates from moment bounds** (`concept-riemann-translated-span`) | §1 Part II, p.12; selection §16.2, p.197 | Diagonal and mixed orbital moments let one choose translates whose span has dimension n≥(1−4/b²)D — nearly all of the projected target V of dimension D. | 96-cell toy space filling to fraction 1-4/b^2. Slider: b. |
| 7 | **Consecutive theta lifts identified by a seesaw identity** (`concept-riemann-theta-seesaw`) | §1 Part III, p.12; seesaw §17.3, p.206; ranks §2.2, p.14 | A chain of m theta lifts climbs unitary groups of growing rank; the measured seesaw (Siegel–Weil) identifies lifts of the translated images so norms can be compared. | Rank ladder of theta lifts with arrows + settling seesaw beam (lift side vs period side). Slider: chain length m. |
| 8 | **Diagonal/mixed moment bounds and Schur's test** (`concept-riemann-orbital-moments`) | §9, p.73 (diagonal §9.2, mixed §9.3); Schur §15, p.177 | Orbital integrals bound the Gram matrix of translates: diagonal entries are large, off-diagonal correlations are controlled, and Schur's test turns row sums into an operator-norm bound. | 12x12 Gram-matrix heatmap, bright diagonal; row-sum/Schur readout. Slider: off-diagonal correlation rho. |
| 9 | **Selmer/cocycle length bounds via Galois representations** (`concept-riemann-selmer-bounds`) | §1 Part IV, p.12; §24, p.297; §25, p.310; crystalline §29.1, p.339 | Hecke systems give Galois representations whose Selmer cocycle modules have lengths bounded polynomially in the twist — the arithmetic control that lets Part V pick one good twist. | Schematic Selmer-length bars under polynomial ceiling C(1+k)^a. Slider: exponent a. |
| 10 | **Product formula over places balancing determinant factors** (`concept-riemann-product-formula`) | §23, p.294; applied §1 Part V, p.12 and §45, p.624 | Determinant factors are estimated place by place (finite, ramified, complex embeddings); the product formula — local log-heights summing to zero — glues them into the global lower bound. | Local log-height bars (recentered to sum exactly 0) + cumulative-sum polyline returning to 0. Slider: places shown. |

## Qwen4-35B-A3B — Yadav, Kumar & Zhao 2026, arXiv:2612.17856

| # | Concept (template id) | Citation | One-line explanation | Viz design |
|---|---|---|---|---|
| 1 | **Host-offloaded n-gram embedding table** (`concept-qwen-host-ngram-table`) | Abstract; §2, p.2; §5.1 Table 1, p.6; ablation §5.5, p.9 | Only 39.7 GB of the 60.2 GB FP8 checkpoint sits on the GPU; the 20.5 GB n-gram table (16 rows read per token) stays in pinned host memory at no measurable cost, leaving a 49.9 GiB KV/state pool. | Stacked GPU-memory bar (weights/pool/rest) vs host table bar; 16 row-dots stream over PCIe. Slider: table fraction on GPU (pool 49.9->30.9 GiB). |
| 2 | **Two-part per-sequence memory and its crossover** (`concept-qwen-state-vs-kv-crossover`) | §2, p.2; §5.1, p.6 (5.9 MiB/1K tokens NVFP4, 20.3 BF16) | Each sequence pays a fixed 60 MiB FP32 Gated-DeltaNet state plus only ~5.9 KiB/token of QSA KV (NVFP4): short requests are state-bound, long ones KV-bound, crossing near 10K tokens. | Log-scale per-sequence memory: flat 60 MiB state vs 5.9 KiB/token KV, crossover ~10.4K marked. Slider: context log2. |
| 3 | **Block-sparse attention selection by a lightweight indexer** (`concept-qwen-qsa-indexer-selection`) | §2, p.2; consequence §5.5, p.9 and §5.6, p.10 | In the 10 QSA layers an MQA indexer scores 4-token blocks and selects up to 512 blocks (2,048 tokens) per query, so attention reads stay bounded however long the context grows. | Block grid with indexer-selected blocks lit (hash-ranked, capped at 2048 tokens) + selection rays. Slider: context log2. |
| 4 | **Speculative draft depth vs accepted length** (`concept-qwen-mtp-draft-depth`) | §5.5 + Table 4, pp.9–10; Figure 2, p.10 | On vLLM/W-chat, two MTP draft tokens match or beat the recipe's three at every concurrency (356 vs 355 tok/s single-user; 4,103 vs 4,050 at c=64): the third draft buys nothing on this GPU. | Grouped bars of measured W-chat throughput at c=1/c=64 for draft depth 0-3 (Table 4). Slider: depth highlight. |
| 5 | **Speculative decoding payoff flips with load and workload** (`concept-qwen-mtp-load-flip`) | §5.4 + Table 3, pp.8–9 | MTP raises single-user speed 15–88% on three engines, but at c=64 on fixed-length traffic it lowers vLLM throughput 15% (rejected drafts are wasted work) while still adding 23% on conversational traffic. | MTP % effect vs log concurrency: fixed-length +22->-15% crossing zero, W-chat +52->+23%; endpoints measured, between schematic. Slider: concurrency. |
| 6 | **NVFP4/FP8/BF16 KV cache: capacity vs throughput tradeoff** (`concept-qwen-kv-precision-capacity`) | §5.5, p.9; pool sizes Table 2, p.7; prefill §5.6, p.10 | Decode throughput barely moves with KV precision (only 10 QSA layers cache, ≤2,048 tokens read), but the same 49.9 GiB pool holds 3.01M tokens in NVFP4 vs 1.41M in BF16; NVFP4 prefill is 5–9% slower. | Pool-capacity bars 3.01/2.11/1.41M tokens for NVFP4/FP8/BF16 with KiB/token. Slider: precision. |
| 7 | **Hybrid prefix caching with recurrent-state checkpoints** (`concept-qwen-prefix-caching`) | §5.5, p.9 | With an 8,192-token shared prefix, prefix caching lifts vLLM from 800 to 1,987 tok/s at c=64 (TTFT 1,265→370 ms) — the largest single-setting effect — and costs ≤1% when it cannot hit. | Request rows: shared-prefix block (cached) + unique tail; throughput readout 800->1987 tok/s. Slider: shared fraction (endpoints measured). |
| 8 | **Long-context decode invariance from bounded reads + fixed state** (`concept-qwen-flat-decode-long-context`) | §5.6 + Figure 3, pp.10–11 | Single-request decode TPOT stays 3.2–4.1 ms from 4K to 256K prompts (fixed GDN state, bounded QSA reads); latency is all prefill, TTFT reaching 9.0 s at 256K with NVFP4 KV. | TPOT flat band 3.2-4.1 ms vs TTFT rising to 9.0 s at 256K, log prompt axis. Slider: prompt log2. |
| 9 | **Power-bound throughput and energy per million tokens** (`concept-qwen-power-energy-per-token`) | §5.7 + Figure 4, p.11 | At c=64 the GPU sits at its 400 W cap (≥90% of samples, mean ≥359 W), and batching collapses energy from 269 to 27 Wh per million output tokens between c=1 and c=64 (vLLM+MTP, W-chat). | Energy 269->27 Wh/1M tok (log-interpolated endpoints) + power rising to 400 W cap line. Slider: concurrency. |
| 10 | **Engine admission limits vs KV-pool capacity** (`concept-qwen-admission-vs-memory`) | §5.2, pp.6–7; Table 2, p.7 | SGLang+MTP admits at most 48 requests, but its 1.26M-token BF16 pool holds only ~38 prompts of 32K — so short prompts are admission-bound and long ones memory-bound; TokenSpeed's 80-sequence cap binds at both lengths. | Bars: SGLang admission cap 48 vs pool/prompt memory capacity vs TokenSpeed cap 80; binding limit highlighted. Slider: prompt length. |
