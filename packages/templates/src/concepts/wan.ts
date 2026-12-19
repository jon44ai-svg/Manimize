import type { ParamDef } from "@manimize/ir/frame";
import { COLORS, fmt } from "../shared.js";
import {
  box,
  clamp01,
  curve,
  dot,
  edge,
  lerp,
  line,
  makeViz,
  plot,
  ramp,
  ring,
  sig,
  tex,
  txt,
} from "./deepseek.js";
import type { ConceptViz } from "./index.js";

/** Wan-Animate-2 concepts (stream D). Original visualizations only:
 *  diagrams/curves derived from the paper's mechanisms and numbers,
 *  no figures, frames, or text reproduced from the PDF. */
const viz = makeViz({
  paperId: "wan-animate-2",
  paperTitle: "Wan-Animate-2: Pushing the Application Boundaries of Character Animation",
  arxiv: "2608.06009",
  prefix: "concept-wan",
  label: "Wan-Animate-2",
});
const slider = (
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  def: number,
): ParamDef[] => [{ key, label, min, max, step, default: def }];
/** Deterministic pseudo-scatter in 0..1 (no Math.random: reproducible IR). */
const hash = (i: number, seed: number): number => {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const wanConcepts: readonly ConceptViz[] = [
  viz({
    slug: "three-paradigms",
    concept: "Three paradigms, three failure modes",
    citation: "§1, pp. 2-3",
    explanation:
      "Explicit skeletons suffer extraction errors and identity drift, implicit latents lose fine dynamics to compression, in-context attention costs quadratically.",
    params: slider("frames", "Sequence frames", 8, 128, 8, 48),
    tex: (v) => [
      `\\text{full in-context attention: } O(N^2),\\ N\\propto ${Math.round(v)}\\ \\text{frames}`,
    ],
    draw: (v, u) => {
      const cards = [
        ["explicit", "skeleton / SMPL", "extraction errors\nidentity drift", COLORS.red],
        ["implicit", "compressed latent", "fine dynamics lost\n(hands, expression)", COLORS.orange],
        ["in-context", "raw driving video", "faithful, but\nquadratic cost", COLORS.blue],
      ] as const;
      const cost = (f: number): number => clamp01((f * v) ** 2 / 128 ** 2);
      return [
        ...cards.flatMap((c, i) => {
          const x = -5.2 + i * 5.2;
          return [
            edge(`card${i}`, [x, 1.7, 4.7, 3.1], c[3], 0.9),
            txt(`name${i}`, [x, 2.85], c[0], c[3], 19),
            txt(`sub${i}`, [x, 2.25], c[1], COLORS.fg, 14),
            ...c[2]
              .split("\n")
              .map((ln, j) => txt(`fail${i}-${j}`, [x, 1.45 - j * 0.55], ln, COLORS.muted, 14)),
          ];
        }),
        plot("quad", curve(cost, [-6.4, 0.4, -3.2, -0.6], u), COLORS.blue, 3),
        plot(
          "lin",
          curve((f) => clamp01((f * v) / 128), [-6.4, 0.4, -3.2, -0.6], u),
          COLORS.green,
          3,
          [7, 5],
        ),
        tex("quad-l", [3.4, -1.15], "\\text{ICL cost } O((N_r+N_l)^2)", COLORS.blue, 15),
        tex("lin-l", [3.4, -1.95], "\\text{Wan-Animate-2 sparse-ref: } O(N_l)", COLORS.green, 15),
        tex(
          "foot",
          [0, -3.95],
          "\\text{key insight: the reference video itself is the motion prior}",
          COLORS.yellow,
          15,
        ),
      ];
    },
  }),
  viz({
    slug: "dual-branch-dit",
    concept: "Dual-branch DiT: clean reference, noisy latent",
    citation: "§3.2, p. 4",
    explanation:
      "Reference and latent streams share QKV projections but the reference branch is anchored at t=0, so motion guidance stays noise-free.",
    params: slider("timestep", "Diffusion timestep t", 0, 1, 0.05, 0.6),
    tex: (v) => [
      `\\text{latent branch at } t=${fmt(v)},\\quad \\text{reference branch anchored at } t=0`,
    ],
    draw: (v, u) => {
      const noise = Array.from({ length: 42 }, (_, i) =>
        dot(
          `nz${i}`,
          [-6.6 + hash(i, 1) * 4.6, 0.4 + hash(i, 2) * 2.6],
          3.5,
          COLORS.purple,
          v * ramp(u, 0, 0.4),
        ),
      );
      const clean = Array.from({ length: 5 }, (_, i) =>
        line(
          `pose${i}`,
          [3.4 + i * 0.85, 0.7],
          [3.4 + i * 0.85 + Math.sin(i * 1.7) * 0.35, 2.9],
          COLORS.green,
          3,
        ),
      );
      return [
        edge("latent", [-4.3, 1.7, 5.4, 3.4], COLORS.purple, 0.9),
        edge("ref", [4.3, 1.7, 5.4, 3.4], COLORS.green, 0.9),
        tex("latent-l", [-4.3, 3.75], `\\text{noisy latent, } t=${fmt(v)}`, COLORS.purple, 15),
        tex("ref-l", [4.3, 3.75], "\\text{reference video, } t=0", COLORS.green, 15),
        ...noise,
        ...clean,
        box("qkv", [0, 1.7, 2.5, 1.5], COLORS.yellow, 0.85),
        txt("qkv-l", [0, 1.95], "shared", "#11131a", 15),
        txt("qkv-l2", [0, 1.4], "QKV", "#11131a", 17),
        line("kv", [1.7, 0.55], [-1.7, 0.55], COLORS.yellow, 3),
        tex(
          "kv-l",
          [0, 0.05],
          "\\text{reference } K,V \\to \\text{latent branch}",
          COLORS.yellow,
          14,
        ),
        tex("prompt-l", [-4.3, -1.15], "\\text{prompt A (target)}", COLORS.muted, 14),
        tex("prompt-r", [4.3, -1.15], "\\text{prompt B (reference)}", COLORS.muted, 14),
        tex(
          "foot",
          [0, -2.6],
          "\\text{separate cross-attention per branch; core DiT weights frozen, QKV trained}",
          COLORS.muted,
          14,
        ),
        tex(
          "foot2",
          [0, -3.5],
          "\\text{clean anchor } \\Rightarrow \\text{stable guidance at every denoising stage}",
          COLORS.green,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "time-align-rope",
    concept: "Time-Align RoPE synchronizes the branches",
    citation: "§3.3, p. 5",
    explanation:
      "Frame-wise token concatenation before RoPE, plus a spatial offset of Ht*Wt for reference tokens, removes positional ambiguity across resolutions.",
    params: slider("frame", "Frame index", 0, 15, 1, 6),
    tex: (v) => [
      `\\text{frame } ${Math.round(v)}:\\ \\text{reference offset} = H_t W_t,\\ \\text{same time index both branches}`,
    ],
    draw: (v, u) => {
      const f = Math.round(v),
        n = 16;
      const strip = (y: number, color: string, tag: string) =>
        Array.from({ length: n }, (_, i) =>
          box(
            `${tag}${i}`,
            [-6.9 + i * 0.62, y, 0.52, 0.85],
            i === f ? COLORS.yellow : color,
            i === f ? 1 : 0.45,
          ),
        );
      const ang = (f / n) * Math.PI * 4;
      return [
        txt("ref-l", [-6.9, 3.15], "reference tokens", COLORS.green, 14),
        txt("lat-l", [-6.9, 1.35], "latent tokens", COLORS.purple, 14),
        ...strip(2.35, COLORS.green, "r"),
        ...strip(0.55, COLORS.purple, "l"),
        line("align", [-6.9 + f * 0.62, 1.95], [-6.9 + f * 0.62, 1.0], COLORS.yellow, 3),
        tex("same", [-6.9 + f * 0.62, -0.25], "\\text{same } t", COLORS.yellow, 14),
        ring("phasor", [5.3, 1.45], 1.55, COLORS.blue, 2.5),
        line(
          "hand",
          [5.3, 1.45],
          [5.3 + Math.cos(ang) * 1.55, 1.45 + Math.sin(ang) * 1.55],
          COLORS.yellow,
          3,
        ),
        dot("hub", [5.3, 1.45], 6, COLORS.yellow),
        tex("rope-l", [5.3, -0.55], "\\text{RoPE phase rotates with position}", COLORS.muted, 13),
        tex(
          "offset",
          [0, -1.7],
          "\\text{reference spatial indices shifted by } H_t W_t \\text{ (no overlap with target)}",
          COLORS.fg,
          14,
        ),
        tex(
          "foot",
          [0, -2.9],
          "\\text{concat frame-wise first, then apply RoPE: one temporal manifold}",
          COLORS.muted,
          14,
        ),
        dot("pulse", [-6.9 + f * 0.62, 2.35], 5 + 3 * ramp(u, 0, 0.5), COLORS.yellow, 0.7),
      ];
    },
  }),
  viz({
    slug: "sparse-ref-attention",
    concept: "Sparse-Ref Attention: attend only to your frame",
    citation: "§3.4, pp. 5-6",
    explanation:
      "Each latent token attends only to its temporally aligned reference tokens, cutting cross-branch attention from O(Nr*Nl) to O(Nl).",
    params: slider("frames", "Frames (tokens per branch)", 4, 16, 1, 10),
    tex: (v) => [
      `O(N_r N_l)=O(${Math.round(v)}^2)=${Math.round(v) ** 2}\\ \\to\\ O(N_l)=${Math.round(v)}\\ \\text{cross-branch pairs}`,
    ],
    draw: (v, u) => {
      const n = Math.round(v),
        cell = 5.6 / n,
        x0 = -6.6,
        y0 = 3.1;
      const cells = Array.from({ length: n * n }, (_, k) => {
        const i = k % n,
          j = Math.floor(k / n),
          diag = i === j;
        return box(
          `c${k}`,
          [x0 + i * cell, y0 - j * cell, cell * 0.88, cell * 0.88],
          diag ? COLORS.yellow : COLORS.blue,
          diag ? ramp(u, 0, 0.4) : 0.13,
        );
      });
      return [
        ...cells,
        txt("axis-x", [x0 + 2.8, y0 + 0.55], "reference keys →", COLORS.muted, 14),
        txt("axis-y", [x0 - 0.75, y0 - 2.8], "latent queries ↓", COLORS.muted, 14),
        tex("full", [3.9, 2.5], `\\text{full ICL: } ${n * n} \\text{ pairs}`, COLORS.blue, 16),
        tex("sparse", [3.9, 1.6], `\\text{sparse-ref: } ${n} \\text{ pairs}`, COLORS.yellow, 16),
        box("full-bar", [3.9, 0.75, 5.6, 0.5], COLORS.blue, 0.7),
        box(
          "sparse-bar",
          [1.1 + 5.6 / n / 2, -0.05, Math.max(5.6 / n, 0.12), 0.5],
          COLORS.yellow,
          0.95,
        ),
        tex(
          "keep",
          [3.9, -1.15],
          "\\text{full self-attention kept within the latent stream}",
          COLORS.muted,
          13,
        ),
        tex(
          "foot",
          [0, -3.6],
          "\\text{frame-aligned motion needs no other frame's reference tokens}",
          COLORS.green,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "viewpoint-lora",
    concept: "Viewpoint LoRA: camera control by text",
    citation: "§3.5, p. 6",
    explanation:
      "Low-rank adapters on cross-attention map discretized azimuth/elevation phrases to camera moves, decoupling viewpoint from the driving video.",
    params: [
      { key: "azimuth", label: "Azimuth (deg)", min: -180, max: 180, step: 30, default: 60 },
      { key: "elevation", label: "Elevation (deg)", min: -45, max: 60, step: 15, default: 15 },
    ],
    tex: (v, p) => [
      `\\text{azimuth } ${Math.round(v)}^\\circ,\\ \\text{elevation } ${Math.round(p["elevation"] ?? 0)}^\\circ \\text{ (12 x 4 discrete views)}`,
    ],
    draw: (v, u, p) => {
      const az = (v * Math.PI) / 180,
        el = p["elevation"] ?? 0;
      const cam: readonly [number, number] = [-3.4 + Math.sin(az) * 3.1, 0.5 + Math.cos(az) * 2.5];
      const side =
        v === 0
          ? "front view"
          : `${v > 0 ? "right" : "left"} ${Math.abs(Math.round(v))}-degree view`;
      const height = el > 20 ? "top angle" : el < -10 ? "bottom view" : "eye level";
      return [
        ring("orbit", [-3.4, 0.5], 2.9, COLORS.muted, 1.5),
        dot("actor", [-3.4, 0.5], 13, COLORS.green),
        txt("actor-l", [-3.4, -0.35], "character", COLORS.green, 14),
        line("view", cam, [-3.4, 0.5], COLORS.yellow, 2.5, [6, 4]),
        box("cam", [cam[0], cam[1], 0.85, 0.6], COLORS.yellow, 0.95),
        txt("cam-l", [cam[0], cam[1] + 0.62], "camera", COLORS.yellow, 13),
        box("prompt", [4.1, 2.3, 6.4, 1.15], COLORS.blue, 0.3),
        txt("prompt-t", [4.1, 2.3], `"${side}, ${height}"`, COLORS.fg, 17),
        tex(
          "lora",
          [4.1, 1.15],
          "\\text{LoRA on cross-attention only; base weights frozen}",
          COLORS.muted,
          13,
        ),
        box("base", [4.1, -0.35, 5.6, 1.1], COLORS.purple, 0.45),
        txt("base-t", [4.1, -0.35], "Wan-Animate-2-Base (frozen)", COLORS.fg, 14),
        box("lora-box", [4.1, -1.55, 1.7, 0.75], COLORS.pink, 0.9 * ramp(u, 0, 0.4) + 0.1),
        txt("lora-t", [4.1, -1.55], "LoRA ΔW", "#11131a", 14),
        tex(
          "foot",
          [0, -3.8],
          "\\text{motion from driving video, viewpoint from text: decoupled}",
          COLORS.green,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "paired-data-filtering",
    concept: "Synthetic paired data, three-way filtering",
    citation: "§2.1, pp. 3-4",
    explanation:
      "Wan-Animate synthesizes aligned character pairs at scale; samples must pass quality, motion, and identity-consistency thresholds to train.",
    params: slider("threshold", "Filter threshold", 0, 1, 0.05, 0.55),
    tex: (v) => [
      `\\text{keep iff } \\min(\\text{quality},\\text{motion},\\text{identity}) \\ge ${fmt(v)}`,
    ],
    draw: (v, u) => {
      const samples = Array.from(
        { length: 24 },
        (_, i) => [hash(i, 3), hash(i, 4), hash(i, 5)] as const,
      );
      const kept = samples.filter((s) => Math.min(...s) >= v).length;
      const dims = [
        ["quality", COLORS.blue],
        ["motion", COLORS.purple],
        ["identity", COLORS.green],
      ] as const;
      return [
        ...samples.map((s, i) => {
          const ok = Math.min(...s) >= v;
          return dot(
            `s${i}`,
            [-6.6 + (i % 8) * 0.95, 2.7 - Math.floor(i / 8) * 1.05],
            9,
            ok ? COLORS.green : COLORS.red,
            ok ? 0.95 : 0.3,
          );
        }),
        tex("kept", [-3.3, -0.75], `\\text{kept } ${kept}/24`, COLORS.yellow, 17),
        ...dims.flatMap((d, j) => {
          const y = 2.7 - j * 1.25,
            pass = samples.filter((s) => (s[j] ?? 0) >= v).length / 24;
          return [
            txt(`dl${j}`, [2.2, y], d[0], d[1], 15),
            edge(`db${j}`, [5.2, y, 4.4, 0.55], COLORS.muted),
            box(
              `df${j}`,
              [3 + pass * 2.2, y, Math.max(pass * 4.4, 0.03), 0.55],
              d[1],
              0.85 * ramp(u, 0, 0.4) + 0.15,
            ),
            tex(
              `dp${j}`,
              [5.2, y - 0.52],
              `${Math.round(pass * 100)}\\% \\text{ pass}`,
              COLORS.muted,
              12,
            ),
          ];
        }),
        tex(
          "src",
          [-3.3, 3.6],
          "\\text{synthesized pairs: same motion, different character}",
          COLORS.muted,
          13,
        ),
        tex(
          "foot",
          [0, -3.3],
          "\\text{real paired data barely exists; synthesis + strict filtering replaces it}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "multiview-synthetic-data",
    concept: "Unreal multi-view data: 12 x 4 labeled cameras",
    citation: "§2.2, p. 4",
    explanation:
      "Synthetic renders cover 12 azimuths by 4 elevations with text labels like 'right 60-degree view', supervising the Viewpoint LoRA.",
    params: [
      { key: "azimuthIdx", label: "Azimuth index", min: 0, max: 11, step: 1, default: 2 },
      { key: "elevationIdx", label: "Elevation index", min: 0, max: 3, step: 1, default: 2 },
    ],
    tex: (v, p) => [
      `\\text{view } (${Math.round(v)}, ${Math.round(p["elevationIdx"] ?? 0)}) \\text{ of } 12\\times4=48 \\text{ labeled viewpoints}`,
    ],
    draw: (v, u, p) => {
      const az = Math.round(v),
        el = Math.round(p["elevationIdx"] ?? 0);
      const deg = az * 30,
        side =
          deg === 0
            ? "front view"
            : deg <= 180
              ? `right ${deg}-degree view`
              : `left ${360 - deg}-degree view`;
      const heights = ["bottom view", "eye level", "raised angle", "top angle"];
      const cells = Array.from({ length: 48 }, (_, k) => {
        const i = k % 12,
          j = Math.floor(k / 12),
          on = i === az && j === el;
        return box(
          `v${k}`,
          [-6.6 + i * 1.02, 2.9 - j * 1.05, 0.9, 0.92],
          on ? COLORS.yellow : COLORS.blue,
          on ? 1 : 0.28 + 0.3 * ramp(u, 0, 0.5),
        );
      });
      return [
        ...cells,
        txt("axis-x", [0, 3.75], "12 azimuths →", COLORS.muted, 14),
        txt("axis-y", [-7.55, 1.3], "4 elevations", COLORS.muted, 13),
        box("label", [0, -1.85, 7.6, 1.05], COLORS.green, 0.3),
        txt("label-t", [0, -1.85], `"${side}, ${heights[el] ?? "eye level"}"`, COLORS.fg, 18),
        tex(
          "foot",
          [0, -3.15],
          "\\text{text labels, not rotation matrices: matches the LoRA's text interface}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "teacher-forcing-chunks",
    concept: "Teacher forcing turns diffusion causal",
    citation: "§4.2, pp. 6-7",
    explanation:
      "Latents split into temporal chunks; the noisy current chunk attends to clean past chunks and itself, never the future, enabling streaming.",
    params: slider("chunk", "Current chunk", 0, 5, 1, 3),
    tex: (v) => [
      `\\text{chunk } ${Math.round(v)} \\text{ (8 frames): attend to clean past + self, mask future}`,
    ],
    draw: (v, u) => {
      const cur = Math.round(v),
        n = 6,
        cell = 0.92,
        x0 = -5.6,
        y0 = 2.9;
      const cells = Array.from({ length: n * n }, (_, k) => {
        const key = k % n,
          query = Math.floor(k / n);
        const color =
          query < cur
            ? COLORS.green
            : query === cur
              ? key <= cur
                ? COLORS.yellow
                : COLORS.red
              : COLORS.muted;
        const op = query === cur ? 0.95 : query < cur ? 0.4 : 0.14;
        return box(
          `m${k}`,
          [x0 + key * cell, y0 - query * cell, cell * 0.88, cell * 0.88],
          color,
          op * (0.4 + 0.6 * ramp(u, 0, 0.4)),
        );
      });
      return [
        ...cells,
        txt("axis-x", [x0 + 2.3, y0 + 0.6], "keys: chunk →", COLORS.muted, 14),
        txt("axis-y", [x0 - 1.15, y0 - 2.3], "queries ↓", COLORS.muted, 14),
        tex("clean", [4.6, 2.7], "\\text{green: clean past (teacher)}", COLORS.green, 14),
        tex("now", [4.6, 1.9], "\\text{yellow: noisy current chunk}", COLORS.yellow, 14),
        tex("mask", [4.6, 1.1], "\\text{red/grey: future masked}", COLORS.red, 14),
        tex("stream", [4.6, 0.1], "\\text{inference: own past chunks}", COLORS.fg, 14),
        tex("stream2", [4.6, -0.65], "\\text{replace the teacher}", COLORS.fg, 14),
        tex(
          "foot",
          [0, -3.7],
          "\\text{global denoising } \\to \\text{ chunk-wise autoregressive synthesis}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "error-buffer",
    concept: "Error buffer fights exposure bias",
    citation: "§4.2, p. 7",
    explanation:
      "Training on clean context but inferring on own imperfect predictions accumulates drift; injecting recorded residuals into context builds robustness.",
    params: slider("error", "Prediction error magnitude", 0, 1, 0.05, 0.5),
    tex: (v) => [
      `\\tilde{z}_{\\mathrm{context}} = z_{\\mathrm{clean}} + \\text{error buffer},\\ |\\text{error}|=${fmt(v)}`,
    ],
    draw: (v, u) => {
      const drift =
        (withBuffer: boolean) =>
        (f: number): number =>
          clamp01(0.92 - v * (withBuffer ? 0.16 : 0.85) * f ** 1.6);
      return [
        edge("panel", [0, 0.35, 13.6, 5.9], COLORS.muted),
        plot("without", curve(drift(false), [-6.4, 6.4, -2.3, 3], u), COLORS.red, 3),
        plot("with", curve(drift(true), [-6.4, 6.4, -2.3, 3], u), COLORS.green, 3),
        tex(
          "without-l",
          [3.2, -1.55],
          "\\text{quality without buffer: drift compounds}",
          COLORS.red,
          14,
        ),
        tex(
          "with-l",
          [3.2, 2.65],
          "\\text{with error buffer: stable over chunks}",
          COLORS.green,
          14,
        ),
        tex("axis", [0, -3.0], "\\text{autoregressive chunks} \\to", COLORS.muted, 14),
        ...Array.from({ length: 8 }, (_, i) =>
          box(
            `ctx${i}`,
            [-6.2 + i * 0.85, 3.75, 0.72, 0.5],
            i % 2 ? COLORS.orange : COLORS.blue,
            0.85,
          ),
        ),
        tex(
          "ctx-l",
          [2.6, 3.75],
          "\\text{context = clean latent + recorded residual}",
          COLORS.orange,
          13,
        ),
        dot("end-with", [6.4, lerp(-2.3, 3, drift(true)(1))], 6, COLORS.green, ramp(u, 0.7, 1)),
        dot("end-without", [6.4, lerp(-2.3, 3, drift(false)(1))], 6, COLORS.red, ramp(u, 0.7, 1)),
        tex(
          "sig",
          [-4.9, 1.9],
          `\\text{robustness} \\approx ${fmt(sig(2 - v * 2))}`,
          COLORS.muted,
          13,
        ),
      ];
    },
  }),
  viz({
    slug: "self-forcing-chunk-backprop",
    concept: "Self-Forcing with chunk-wise backpropagation",
    citation: "§4.3, pp. 7-8; §5.5, p. 12",
    explanation:
      "Roll out without gradients, score whole sequence with DMD real/fake models, then backprop per chunk: memory scales with chunk, not sequence.",
    params: slider("chunks", "Chunks in sequence", 2, 32, 1, 16),
    tex: (v) => [
      `\\text{peak memory: } O(\\text{sequence}=${Math.round(v)} \\text{ chunks}) \\to O(\\text{1 chunk})`,
    ],
    draw: (v, u) => {
      const n = Math.round(v);
      const phases = ["1 rollout\nno grad", "2 DMD\nreal/fake", "3 backprop\nper chunk"];
      return [
        ...phases.flatMap((s, i) => {
          const x = -5.2 + i * 5.2;
          return [
            box(
              `ph${i}`,
              [x, 2.5, 4.7, 1.7],
              [COLORS.blue, COLORS.purple, COLORS.green][i] ?? COLORS.blue,
              0.35 + 0.55 * ramp(u, i * 0.25, i * 0.25 + 0.3),
            ),
            ...s
              .split("\n")
              .map((ln, j) => txt(`phl${i}-${j}`, [x, 2.85 - j * 0.6], ln, COLORS.fg, 15)),
            ...(i < 2 ? [line(`ar${i}`, [x + 2.4, 2.5], [x + 2.8, 2.5], COLORS.fg, 3)] : []),
          ];
        }),
        plot(
          "mem-naive",
          curve((f) => clamp01((f * n) / 32), [-6.4, 0.6, -3.1, 0.7], u),
          COLORS.red,
          3,
        ),
        plot(
          "mem-chunk",
          curve(() => 1 / 32, [-6.4, 0.6, -3.1, 0.7], u),
          COLORS.green,
          3,
          [7, 5],
        ),
        dot("mem-now", [lerp(-6.4, 0.6, n / 32), lerp(-3.1, 0.7, n / 32)], 6, COLORS.red),
        tex(
          "naive-l",
          [4.1, 0.35],
          "\\text{naive: memory } \\propto \\text{sequence}",
          COLORS.red,
          14,
        ),
        tex(
          "chunk-l",
          [4.1, -0.5],
          "\\text{chunk-wise: } \\propto \\text{one chunk}",
          COLORS.green,
          14,
        ),
        tex("sever", [4.1, -1.8], "\\text{graph severed; one update at end}", COLORS.muted, 13),
        tex(
          "foot",
          [0, -3.95],
          "\\text{3-step denoising, 24 fps at } 400\\times720",
          COLORS.yellow,
          14,
        ),
      ];
    },
  }),
];
