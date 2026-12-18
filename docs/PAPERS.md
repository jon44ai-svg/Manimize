# POC papers — manifest

Jo request 2026-12-18 22:23 IST: download 10 research papers (Attention Is All
You Need, latest Wan release, Qwen4 release, Riemann hypothesis proof, etc.)
and create visualizations for each concept as Manimize POC artifacts.

Selection verified 2026-12-18 (web + arXiv). PDFs downloaded to
`research/papers/<arxiv-id>.pdf` and committed via **Git LFS** per Jo
2026-12-18 22:27 IST (`.gitattributes`: `research/papers/*.pdf filter=lfs`;
~65 MB total, inside GitHub's free 1 GB LFS storage / 1 GB-month bandwidth
tier for the account — clones/CI pulls of the PDFs consume bandwidth, so CI
does not check out LFS objects). Visualizations are original Manimize
scenes; no paper figures are copied. One interactive scene per paper in the
web app under `/papers`, template ids `paper-*`.

## Honest status notes (Jo's examples)

- **Wan:** latest Wan overall is Wan 3.0 (Aug 2026), but Wan 2.5→3.0 are
  closed/API-only with no paper or weights. Latest downloadable Wan *paper*
  is **Wan-Animate-2** (arXiv:2608.06009, Aug 2026, open weights, Wan 2.2
  backbone). That is the paper visualized; the scene also covers the Wan
  family concepts (DiT denoising, driving-video conditioning, viewpoint
  control, real-time Lite streaming).
- **Qwen4:** exists. Qwen4-Max (closed, 16 Nov 2026) and first open-weight
  **Qwen4-35B-A3B** (3–4 Dec 2026, Apache-2.0, 1M context, hybrid Gated
  DeltaNet + Qwen Sparse Attention, 256-expert MoE, n-gram embedding, MTP).
  No official Qwen4 arXiv technical report was found; the downloaded paper is
  the deployment analysis arXiv:2612.17856, which documents the architecture.
- **Riemann:** see the dedicated research section below. Short version: a
  Lean proof announced 20 Nov 2026 passed every machine check and was
  certified by Lean FRO/Mathlib, but as of 18 Dec 2026 there is **no
  peer-reviewed, human-readable accepted proof**; Clay lists RH as "Active",
  evaluation pending. The scene captions it as claimed/unreviewed.

## Riemann hypothesis — status research (2026-12-18, Jo request)

**Is there an accepted proof? Not by the usual standards yet — but the
situation changed in November 2026.**

Timeline of the 2026 claims:

- **20 Nov 2026:** Levent Alpöge (Anthropic), working with Claude, announced
  a proof of RH and GRH for Dirichlet L-functions, released only as Lean 4
  code (~17.4M lines, 175,187 files) with a four-page note — no readable
  paper.
- **21 Nov:** Lean FRO + Mathlib Initiative certified statement and proof;
  Andrew Sutherland's independent verification (kernel replay, comparator,
  third-party checkers nanoda/con-leche/con-ron) found no rejection; all
  checks finished by 25–27 Nov.
- **23 Nov:** Clay Mathematics Institute relabeled RH from "Unsolved" to
  "Active"; its rules (refereed publication + two years + general
  acceptance) are unchanged. Clay commented 4 Dec: following, unhurried.
- **24 Nov:** G.R.H. Polymath announced on Terence Tao's blog (Sahay, Sawin,
  Silberman) to extract a human-readable proof. Tao: digesting will take
  time; early analysis suggests Langlands programme / arithmetic geometry.
- **25 Nov:** Luke Sernau et al. published a shorter Lean version
  (~76k lines compact, ~300k readable), also machine-checked.
- **27 Nov–1 Dec:** Baiying Liu posted the claimed complete *written* proof
  (arXiv:2611.38136, the paper downloaded here, 698 pp.) following Sernau's
  arrangement — unreviewed, nobody has reported checking it.
- **12 Dec:** OpenAI posted a second, independent claimed proof of the
  *extended* RH (Dedekind zeta of every number field), 145-page paper + Lean;
  machine checks pass, statement fidelity/expert review open.

So: **machine-certified ≠ accepted.** No mathematician has read the proof
through or can explain why it works; there is no peer review. The scene
therefore shows the classical picture and labels the proof claimed/unreviewed.

Classical approaches the scene draws on:

- **Zeros computation:** first 10^13 nontrivial zeros verified on the line
  (Gourdon–Demichel 2004; Platt–Trudgian rigorous to height 3×10^12, 2021;
  Odlyzko spot-checks near the 10^22nd zero). Falsification power only —
  finite checks cannot prove an infinite statement (Littlewood/Skewes
  warning: π(x)−li(x) eventually flips sign).
- **Proportion on the line:** Hardy 1914 infinitely many; Selberg 1942
  positive proportion; Levinson 1974 ≥1/3; Conrey 1989 ≥2/5; Pratt–Robles
  et al. 2020 ≥41.7%.
- **Hilbert–Pólya:** zeros as eigenvalues of a self-adjoint operator would
  force them real (on the line). Montgomery–Dyson: zero spacings match GUE
  random-matrix statistics — strong evidence, no operator constructed
  (Berry–Keating H=xp not rigorous).
- **Function-field analogue:** RH over finite fields is a theorem (Weil
  1948, Deligne 1974) via geometry Spec ℤ does not have — the classic wall.
- **Explicit formula:** each zero contributes a wave to π(x)−li(x); zeros on
  the line keep the error O(√x log x) — visualized in the scene's bottom
  panel (error oscillation vs Σcos(γ ln x)/√(¼+γ²)).

Sources: [cairn-commons status 18 Dec 2026](https://cairn-commons.com/guides/riemann-hypothesis-proof-claim-november-2026) ·
[papex.org claim analysis](https://papex.org/blog/riemann-hypothesis-alpoge-claude-lean-proof) ·
[Unicamp digest Dec 2026](https://www.cbg.ime.unicamp.br/GeometrIALab/en/blog/digest-november-2026/) ·
[Polymath coverage](https://www.vibemathlab.com/news/riemann-hypothesis-polymath-2026-11) ·
[evidence/computation history](https://learn.basecamplens.com/riemann-hypothesis/09-evidence) ·
[approaches survey](https://www.clasentri.com/solutions/riemann.php)

## The 10 papers

| # | Paper | Authors | Year | arXiv | Pages | Size (B) | Scene |
|---|-------|---------|------|-------|------:|---------:|-------|
| 1 | Attention Is All You Need | Vaswani et al. | 2017 | [1706.03762](https://arxiv.org/abs/1706.03762) | 15 | 2,215,244 | `paper-attention` |
| 2 | Wan-Animate-2: Pushing the Application Boundaries of Character Animation | Wang et al. (Tongyi Lab) | 2026 | [2608.06009](https://arxiv.org/abs/2608.06009) | 14 | 37,121,060 | `paper-wan` |
| 3 | Qwen4-35B-A3B on One H100: A Deployment-Centric Analysis of a Hybrid Linear/Sparse-Attention Mixture-of-Experts Model | Yadav, Kumar, Zhao | 2026 | [2612.17856](https://arxiv.org/abs/2612.17856) | 24 | 384,079 | `paper-qwen4` |
| 4 | On a complete written proof of the Generalized Riemann Hypothesis for Dirichlet L-Functions | Baiying Liu | 2026 | [2611.38136](https://arxiv.org/abs/2611.38136) | 698 | 3,994,629 | `paper-riemann` |
| 5 | Denoising Diffusion Probabilistic Models | Ho, Jain, Abbeel | 2020 | [2006.11239](https://arxiv.org/abs/2006.11239) | 25 | 10,267,274 | `paper-diffusion` |
| 6 | FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness | Dao, Fu, Ermon, Rudra, Ré | 2022 | [2205.14135](https://arxiv.org/abs/2205.14135) | 34 | 2,630,825 | `paper-flashattention` |
| 7 | LoRA: Low-Rank Adaptation of Large Language Models | Hu et al. | 2021 | [2106.09685](https://arxiv.org/abs/2106.09685) | 26 | 1,609,513 | `paper-lora` |
| 8 | Mamba: Linear-Time Sequence Modeling with Selective State Spaces | Gu, Dao | 2023 | [2312.00752](https://arxiv.org/abs/2312.00752) | 36 | 1,168,615 | `paper-mamba` |
| 9 | DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via Reinforcement Learning | DeepSeek-AI et al. | 2025 | [2501.12948](https://arxiv.org/abs/2501.12948) | 86 | 5,034,998 | `paper-deepseek-r1` |
| 10 | Scaling Laws for Neural Language Models | Kaplan et al. | 2020 | [2001.08361](https://arxiv.org/abs/2001.08361) | 30 | 2,493,004 | `paper-scaling` |

Rationale for the extra six: each is a distinct, highly visual concept class
not covered by Jo's four — generative denoising (DDPM), IO-aware systems
(FlashAttention), parameter-efficient adaptation (LoRA), state-space sequence
models (Mamba), RL-for-reasoning (DeepSeek-R1/GRPO), and empirical power laws
(Scaling Laws). Together they exercise heatmaps, tiling, matrix blocks,
particle noise, state scans, group sampling, and log-log plots in the IR.

## SHA-256 of downloaded PDFs (local copies)

```
bdfaa68d8984f0dc02beaca527b76f207d99b666d31d1da728ee0728182df697  1706.03762.pdf
a41bd7877fd1a6bcbba096b2619618bd2f90e02488f2365644903eb2f7c6a494  2001.08361.pdf
aee5e07a802e8dfd2a386374c94fd61d1d056cb7e1e0fec4f28e8120ff5d8505  2006.11239.pdf
e9a0d3128767db616085dc0f4e6e455e672e89af823e8ed1282793682787395a  2106.09685.pdf
ca7f9fda10b90fc05dd291a3accc85e9c1a4a860b99b31928dab03ed3fcb14e4  2205.14135.pdf
adf70ed1803c85b1899dec3e21f3af0b124411439e8654b840ea65f7b9f52b2e  2312.00752.pdf
b191b0a365a64b4ab2791d117069ed17a2933d03554a662ced58b37df52018f4  2501.12948.pdf
06c720cab1411a4fafad791e7ce13132e7e3be70b56067e76dd807d6a2561a4b  2608.06009.pdf
9e3c0ef2572b11c966cecac65548cfde72a71cec39f460fb1fa9698894022bcc  2611.38136.pdf
1f83a0694f25212c0d2b0521c66b12e1fbb6272cc824c305999976d143f79ab7  2612.17856.pdf
```

Downloaded 2026-12-18 from `https://arxiv.org/pdf/<id>`. License note: arXiv
papers are under arXiv's non-exclusive distribution license unless the paper
states otherwise (Attention grants reproduction of tables/figures for
journalistic/scholarly use with attribution); local research use only here.

## Git LFS push status (2026-12-18)

PDFs are committed as LFS pointers (`.gitattributes` + `git lfs track`,
git-lfs 3.4.1 installed in the VM). **LFS objects could not be uploaded from
this environment:** the PAT lives in Secure Vault (value unreadable) and the
connector only authorizes requests to `api.github.com`, while the Git LFS
batch/upload API lives on `github.com/<owner>/<repo>.git/info/lfs/...`.
Pointer files therefore reach GitHub via the Git Data API, but the objects
(~65 MB) do not — a fresh clone will fail to smudge the PDFs until objects
are pushed. Fix options, either: (1) Jo runs `git lfs push origin main` from
a machine with GitHub credentials after pulling, or (2) register a
`github.com` host credential for Muse (secure setup) so the LFS batch API
can be called with the PAT. CI does not fetch LFS objects
(`actions/checkout` default `lfs: false`), so CI is unaffected and no LFS
bandwidth is consumed there. Free tier: 1 GB LFS storage + 1 GB/month
bandwidth per account; this set is ~65 MB.
