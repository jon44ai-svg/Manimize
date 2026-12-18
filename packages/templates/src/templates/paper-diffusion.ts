import type { Particle, SceneNode } from "@manimize/ir/frame";
import { COLORS, axes, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * DDPM (Ho et al., 2020, arXiv:2006.11239) — paper explainer.
 * Forward process q(x_t|x_{t-1}) gradually noises data to N(0,I) under a
 * linear beta schedule; the closed form q(x_t|x_0) = N(sqrt(alphaBar_t) x_0,
 * (1-alphaBar_t) I) is sampled exactly here, so the particle shape dissolves
 * with the true coefficients. The learned reverse p_theta(x_{t-1}|x_t)
 * (via epsilon_theta) then reforms it. T is scaled down from the paper's
 * 1000 for legibility; the schedule maths is unchanged.
 *
 * NOTE: uses the `rect` node kind ({id,kind:"rect",at:[cx,cy],width,
 * height,style:{fill,stroke,opacity,width}}). Typecheck depends on
 * RectNode landing in @manimize/ir/frame; until then rect literals are
 * the only expected errors in this file.
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 10;
const BETA_MIN = 0.0001; // beta_1 in the paper
const PARAMS = [
  {
    key: "betaMax",
    label: "Beta max (β_T)",
    min: 0.005,
    max: 0.08,
    step: 0.001,
    default: 0.02,
    tex: "\\beta_T",
  },
  { key: "steps", label: "Steps T", min: 20, max: 1000, step: 10, default: 200, tex: "T" },
  { key: "complexity", label: "Shape complexity", min: 1, max: 6, step: 1, default: 3, tex: "k" },
] as const;

/** Deterministic hash noise in [0,1) — no Math.random, same frame every run. */
const rand01 = (seed: number): number => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Seeded standard normal via Box–Muller on the hash noise. */
function gauss(seed: number): number {
  const a = Math.max(rand01(seed), 1e-9);
  const b = rand01(seed + 7919);
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
}

/** Linear beta schedule beta_1..beta_T and cumulative alphaBar_0..alphaBar_T. */
function schedule(betaMax: number, steps: number): { betas: number[]; alphaBars: number[] } {
  const betas: number[] = [];
  const alphaBars: number[] = [1];
  let prod = 1;
  for (let i = 1; i <= steps; i++) {
    const beta = BETA_MIN + ((betaMax - BETA_MIN) * (i - 1)) / Math.max(steps - 1, 1);
    betas.push(beta);
    prod *= 1 - beta;
    alphaBars.push(prod);
  }
  return { betas, alphaBars };
}

/** Data point x_0: filled k-lobed flower, golden-angle sampling. */
function shapePoint(i: number, count: number, lobes: number): readonly [number, number] {
  const theta = i * 2.399963; // golden angle
  const frac = Math.sqrt((i + 0.5) / count);
  const r = 1.8 * (0.72 + 0.28 * Math.cos(lobes * theta)) * frac;
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

/** Exact q(x_t|x_0) sample: sqrt(alphaBar) x_0 + sqrt(1-alphaBar) eps. */
function noised(
  i: number,
  count: number,
  lobes: number,
  alphaBar: number,
  cx: number,
  cy: number,
  scale: number,
): readonly [number, number] {
  const x0 = shapePoint(i, count, lobes);
  const keep = Math.sqrt(alphaBar);
  const noise = Math.sqrt(1 - alphaBar);
  return [
    cx + scale * (keep * x0[0] + noise * gauss(i * 2 + 101) * 0.95),
    cy + scale * (keep * x0[1] + noise * gauss(i * 2 + 202) * 0.95),
  ];
}

const particleColor = (alphaBar: number): string =>
  alphaBar > 0.62
    ? COLORS.green
    : alphaBar > 0.3
      ? COLORS.purple
      : alphaBar > 0.08
        ? COLORS.orange
        : COLORS.red;

const text = (
  id: string,
  x: number,
  y: number,
  value: string,
  color: string = COLORS.fg,
  fontSize = 16,
  align: "left" | "center" | "right" = "center",
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text: value,
  align,
  style: { fill: color, fontSize },
});

export const paperDiffusion = defineTemplate({
  id: "paper-diffusion",
  title: "Denoising Diffusion (DDPM, Ho et al., 2020)",
  description:
    "Forward q(x_t|x_{t-1}) noises data to N(0,I) under a linear beta schedule; the learned " +
    "reverse p_theta denoises it back. Particles dissolve and reform with exact alphaBar coefficients.",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => [
    "\\text{DDPM (Ho et al. 2020, arXiv:2006.11239)}",
    "q(x_t\\mid x_{t-1}) = \\mathcal{N}\\!\\left(\\sqrt{1-\\beta_t}\\,x_{t-1},\\; \\beta_t I\\right)",
    `q(x_t\\mid x_0) = \\mathcal{N}\\!\\left(\\sqrt{\\bar\\alpha_t}\\,x_0,\\; (1-\\bar\\alpha_t) I\\right),\\quad \\beta_T=${fmt(num(p, "betaMax"), 3)},\\ T=${fmt(num(p, "steps"), 0)}`,
    "p_\\theta(x_{t-1}\\mid x_t) = \\mathcal{N}\\!\\left(\\mu_\\theta(x_t,t),\\; \\Sigma_\\theta\\right),\\quad \\epsilon_\\theta(x_t,t)\\approx\\epsilon",
  ],
  build: (p, t) => {
    const betaMax = num(p, "betaMax");
    const steps = Math.round(num(p, "steps"));
    const lobes = Math.round(num(p, "complexity"));
    const { betas, alphaBars } = schedule(betaMax, steps);
    const u = t / DURATION;

    // Timeline: forward 0–46%, hold at pure noise, reverse 54–100%.
    const forward = u < 0.54;
    const s = u < 0.46 ? u / 0.46 : u < 0.54 ? 1 : 1 - (u - 0.54) / 0.46;
    const stepIdx = Math.min(steps, Math.round(s * steps));
    const alphaBar = alphaBars[stepIdx] ?? 0;
    const beta = betas[Math.max(0, stepIdx - 1)] ?? BETA_MIN;
    const nodes: SceneNode[] = [];

    nodes.push(
      text("title", -7.8, 4.22, "Denoising Diffusion Probabilistic Models", COLORS.fg, 22, "left"),
    );
    nodes.push(
      texLabel("cite", 4.15, 4.2, "\\text{Ho et al. 2020 · arXiv:2006.11239}", COLORS.muted, 15),
    );
    nodes.push(
      texLabel(
        "forward-eq",
        -7.8,
        3.72,
        "q(x_t\\mid x_{t-1}) = \\mathcal{N}\\!\\left(\\sqrt{1-\\beta_t}\\,x_{t-1},\\; \\beta_t I\\right)",
        COLORS.orange,
        17,
      ),
    );

    /* ---- particle cloud: shape dissolves to noise and reforms ---- */
    const cloud: readonly [number, number] = [-3.9, 0.3];
    nodes.push({
      id: "cloud-boundary",
      kind: "circle",
      center: cloud,
      radius: 2.18,
      style: { stroke: COLORS.muted, width: 1.2, opacity: 0.45, dash: [5, 6] },
    });
    const outline = Array.from({ length: 97 }, (_, i) => {
      const theta = (i / 96) * Math.PI * 2;
      const r = 1.8 * (0.72 + 0.28 * Math.cos(lobes * theta)) * Math.sqrt(alphaBar);
      return [cloud[0] + r * Math.cos(theta), cloud[1] + r * Math.sin(theta)] as const;
    });
    nodes.push({
      id: "shape-outline",
      kind: "plot",
      points: outline,
      style: { stroke: COLORS.green, width: 2, opacity: 0.25 + 0.65 * alphaBar },
    });

    const count = 150;
    const items: Particle[] = Array.from({ length: count }, (_, i) => {
      const at = noised(i, count, lobes, alphaBar, cloud[0], cloud[1], 1);
      // Small deterministic jitter on the reverse leg: stochastic sampling.
      const jitter = forward ? 0 : 0.05 * Math.sqrt(beta * 50);
      return {
        at: [
          at[0] + jitter * gauss(i * 3 + stepIdx),
          at[1] + jitter * gauss(i * 3 + stepIdx + 500),
        ] as const,
        radius: 3,
        color: particleColor(alphaBar),
        opacity: 0.92,
      };
    });
    nodes.push({ id: "cloud", kind: "particles", items });

    // Direction arrows above the cloud; the active leg is lit.
    nodes.push(
      {
        id: "arrow-forward",
        kind: "vector",
        from: [-6.15, 2.92],
        to: [-1.65, 2.92],
        style: { stroke: COLORS.orange, width: 3, opacity: forward ? 1 : 0.3 },
      },
      {
        id: "arrow-reverse",
        kind: "vector",
        from: [-1.65, 2.52],
        to: [-6.15, 2.52],
        style: { stroke: COLORS.green, width: 3, opacity: forward ? 0.3 : 1 },
      },
    );
    nodes.push(texLabel("x0-label", -6.35, 3.18, "x_0\\ \\text{(data)}", COLORS.green, 15));
    nodes.push(texLabel("xT-label", -2.55, 3.18, "x_T \\sim \\mathcal{N}(0,I)", COLORS.red, 15));
    nodes.push(
      text(
        "forward-label",
        -3.9,
        3.2,
        "forward q: add noise",
        forward ? COLORS.orange : COLORS.muted,
        14,
      ),
    );
    nodes.push(
      text(
        "reverse-label",
        -3.9,
        2.18,
        "reverse pθ: learned denoising",
        forward ? COLORS.muted : COLORS.green,
        14,
      ),
    );

    nodes.push(
      text(
        "phase",
        -3.9,
        -2.18,
        s >= 1
          ? "pure noise — nothing of the data remains"
          : forward
            ? "forward: data → noise"
            : "reverse: noise → data",
        s >= 1 ? COLORS.red : forward ? COLORS.orange : COLORS.green,
        16,
      ),
    );
    nodes.push({
      id: "state-tex",
      kind: "tex",
      at: [-3.9, -2.62],
      align: "center",
      tex: `t = ${stepIdx} / ${steps},\\quad \\bar\\alpha_t = ${fmt(alphaBar, 3)},\\quad \\beta_t = ${fmt(beta, 4)}`,
      style: { fill: COLORS.muted, fontSize: 15 },
    });

    // Timeline bar with forward/reverse split.
    nodes.push({
      id: "timeline-bg",
      kind: "rect",
      at: [-3.9, -3.28],
      width: 5.6,
      height: 0.18,
      style: { fill: COLORS.muted, stroke: COLORS.muted, opacity: 0.3, width: 1 },
    });
    nodes.push({
      id: "timeline-fill",
      kind: "rect",
      at: [-6.7 + (5.6 * Math.max(u, 0.01)) / 2, -3.28],
      width: Math.max(5.6 * u, 0.06),
      height: 0.18,
      style: {
        fill: forward ? COLORS.orange : COLORS.green,
        stroke: forward ? COLORS.orange : COLORS.green,
        opacity: 0.95,
        width: 1,
      },
    });
    nodes.push({
      id: "timeline-split",
      kind: "line",
      from: [-3.9, -3.45],
      to: [-3.9, -3.11],
      style: { stroke: COLORS.fg, width: 2 },
    });
    nodes.push(text("timeline-fwd", -5.3, -3.68, "forward", COLORS.muted, 13));
    nodes.push(text("timeline-rev", -2.5, -3.68, "reverse", COLORS.muted, 13));
    nodes.push(
      texLabel(
        "closed-form",
        -7.8,
        -4.18,
        "q(x_t\\mid x_0) = \\mathcal{N}\\!\\left(\\sqrt{\\bar\\alpha_t}\\,x_0,\\; (1-\\bar\\alpha_t) I\\right)",
        COLORS.blue,
        15,
      ),
    );

    /* ---- beta schedule + alphaBar decay (right panel) ---- */
    nodes.push(text("schedule-title", 4.7, 3.72, "noise schedule", COLORS.fg, 17));
    nodes.push(
      axes(
        { xMin: 1.7, xMax: 7.7, yMin: -1.15, yMax: 3.35 },
        { xLabel: "t", yLabel: "", grid: true },
      ),
    );
    const plotX = (v: number): number => 1.95 + v * 5.5;
    const plotY = (v: number): number => -0.85 + v * 3.85;
    const betaCurve = Array.from({ length: 61 }, (_, i) => {
      const v = i / 60;
      const b = betas[Math.min(steps - 1, Math.floor(v * steps))] ?? betaMax;
      return [plotX(v), plotY(b / betaMax)] as const;
    });
    const alphaCurve = Array.from({ length: 61 }, (_, i) => {
      const v = i / 60;
      const ab = alphaBars[Math.round(v * steps)] ?? 0;
      return [plotX(v), plotY(ab)] as const;
    });
    nodes.push({
      id: "beta-curve",
      kind: "plot",
      points: betaCurve,
      style: { stroke: COLORS.orange, width: 2.5 },
    });
    nodes.push({
      id: "alpha-curve",
      kind: "plot",
      points: alphaCurve,
      style: { stroke: COLORS.blue, width: 2.5 },
    });
    nodes.push({
      id: "schedule-marker-line",
      kind: "line",
      from: [plotX(s), plotY(0)],
      to: [plotX(s), plotY(1)],
      style: { stroke: COLORS.fg, width: 1.2, opacity: 0.55, dash: [4, 4] },
    });
    nodes.push(
      {
        id: "beta-marker",
        kind: "point",
        at: [plotX(s), plotY(beta / betaMax)],
        radius: 5,
        style: { fill: COLORS.orange },
      },
      {
        id: "alpha-marker",
        kind: "point",
        at: [plotX(s), plotY(alphaBar)],
        radius: 5,
        style: { fill: COLORS.blue },
      },
    );
    nodes.push(
      texLabel("beta-legend", 2.05, 3.02, "\\beta_t\\ \\text{(scaled)}", COLORS.orange, 15),
    );
    nodes.push(
      texLabel("alpha-legend", 2.05, 2.62, "\\bar\\alpha_t = \\prod (1-\\beta_i)", COLORS.blue, 15),
    );
    nodes.push(
      texLabel(
        "schedule-note",
        4.35,
        -1.02,
        `\\beta_1=10^{-4} \\to \\beta_T=${fmt(betaMax, 3)}\\ \\text{linear}`,
        COLORS.muted,
        13,
      ),
    );

    nodes.push(
      texLabel(
        "reverse-eq",
        1.85,
        -1.52,
        "p_\\theta(x_{t-1}\\mid x_t) = \\mathcal{N}\\!\\left(\\mu_\\theta(x_t,t),\\; \\Sigma_\\theta\\right)",
        COLORS.green,
        15,
      ),
    );
    nodes.push(
      texLabel(
        "epsilon-eq",
        1.85,
        -1.92,
        "\\epsilon_\\theta(x_t,t) \\approx \\epsilon\\ \\text{(predict the noise)}",
        COLORS.muted,
        14,
      ),
    );

    /* ---- snapshot strip along the chain ---- */
    nodes.push(text("snapshots-label", 4.8, -2.34, "snapshots along the chain", COLORS.muted, 14));
    for (let i = 0; i < 5; i++) {
      const cx = 2.3 + i * 1.25;
      const cy = -3.18;
      const snapAlpha = alphaBars[Math.round((i / 4) * steps)] ?? 0;
      const active = Math.abs(s - i / 4) < 0.13;
      nodes.push({
        id: `snapshot-frame-${i}`,
        kind: "rect",
        at: [cx, cy],
        width: 1.08,
        height: 1.3,
        style: {
          fill: "rgba(88,196,221,0.05)",
          stroke: active ? COLORS.yellow : COLORS.muted,
          opacity: active ? 1 : 0.55,
          width: active ? 2.5 : 1.2,
        },
      });
      const snapCount = 36;
      const snapItems: Particle[] = Array.from({ length: snapCount }, (_, j) => ({
        at: noised(j, snapCount, lobes, snapAlpha, cx, cy, 0.3),
        radius: 2,
        color: particleColor(snapAlpha),
        opacity: 0.9,
      }));
      nodes.push({ id: `snapshot-${i}`, kind: "particles", items: snapItems });
      const label = i === 0 ? "x_0" : i === 4 ? "x_T" : `x_{${fmt(i / 4)}T}`;
      nodes.push({
        id: `snapshot-tex-${i}`,
        kind: "tex",
        at: [cx, -4.08],
        align: "center",
        tex: label,
        style: { fill: active ? COLORS.yellow : COLORS.muted, fontSize: 14 },
      });
    }

    return baseScene(
      "paper-diffusion",
      "Denoising Diffusion (DDPM, Ho et al., 2020)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      nodes,
    );
  },
});
