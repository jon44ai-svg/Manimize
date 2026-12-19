import type { ParamDef, SceneNode } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num, type Template } from "../types.js";
/** One mined paper concept plus its original interactive visualization.
 * max-lines exception (like templates/paper-*.ts): 10 concepts + shared
 * engine in one owned file; integrator to add the oxlint override. */
export interface ConceptViz {
  readonly id: string;
  readonly paperId: string;
  readonly arxiv: string;
  readonly title: string;
  readonly concept: string;
  readonly explanation: string;
  readonly citation: string;
  readonly template: Template;
}
export type VizMode = "bars" | "curve" | "grid" | "chain";
export type LabeledValue = readonly [string, number];
type ParamSpec = readonly [string, string, number, number, number, string];
type Series = (value: number, progress: number) => readonly LabeledValue[];
type Meta = readonly [string, string, string];
type Cite = readonly [string, VizMode, ParamSpec];
/** Spec tuple: [meta, cite, explanation, tex, series]; see docs/concepts. */
export type ConceptSpec = readonly [Meta, Cite, string, string, Series];
const DURATION = 8;
const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
export const PALETTE = [COLORS.blue, COLORS.green, COLORS.orange, COLORS.purple, COLORS.pink];
const LABEL_STYLE = { fill: COLORS.muted, fontSize: 13 };
export function vizLabel(id: string, x: number, y: number, text: string): SceneNode {
  return { id, kind: "text", at: [x, y], text, align: "center", style: LABEL_STYLE };
}
type RectArgs = readonly [string, number, number, number, number, string, number];
export function vizRect([id, x, y, w, h, fill, opacity]: RectArgs): SceneNode {
  return { id, kind: "rect", at: [x, y], width: w, height: h, style: { fill, opacity } };
}
function cloud(frame: number, cx: number, spread: number): SceneNode {
  const items = Array.from({ length: 16 }, (_, i) => ({
    at: [
      cx + spread * Math.cos(i * 2.399) * (0.25 + 0.05 * i),
      0.1 + spread * 1.35 * Math.sin(i * 2.399) * (0.25 + 0.05 * i),
    ] as const,
    radius: 3,
    color: COLORS.green,
    opacity: 0.9,
  }));
  return { id: `cloud-${frame}`, kind: "particles", items };
}
const wrapText = (s: string): string[] =>
  s.length <= 76 ? [s] : [s.slice(0, s.lastIndexOf(" ", 76)), s.slice(s.lastIndexOf(" ", 76) + 1)];
/** alphaBar_t under the linear beta schedule (log-product approximation). */
export const alphaBarAt = (betaMax: number, t: number): number => {
  const betaT = 0.0001 + ((betaMax - 0.0001) * t) / 1000;
  return Math.exp(-(t * (0.0001 + betaT)) / 2 - (t * betaT * betaT) / 6);
};
export const labeled = (xs: readonly number[], fn: (x: number) => number): LabeledValue[] =>
  xs.map((x) => [`${x}`, fn(x)] as const);
export function vizNodes(mode: VizMode, values: readonly LabeledValue[], u: number): SceneNode[] {
  const max = Math.max(1e-9, ...values.map(([, v]) => Math.abs(v)));
  const active = Math.min(values.length - 1, Math.floor(u * values.length));
  if (mode === "curve") {
    const lo = Math.min(...values.map(([, v]) => v));
    const pts = values.map(
      ([, v], i) =>
        [-6 + (12 * i) / (values.length - 1), -1.9 + (3.8 * (v - lo)) / (max - lo || 1)] as const,
    );
    return [
      vizRect(["axis", 0, -1.9, 12, 0.03, COLORS.muted, 0.7]),
      { id: "curve", kind: "plot", points: pts, style: { stroke: COLORS.blue, width: 3 } },
      vizRect([
        "marker",
        pts[active]?.[0] ?? 0,
        pts[active]?.[1] ?? 0,
        0.22,
        0.22,
        COLORS.yellow,
        1,
      ]),
      ...values.map(([text], i) => vizLabel(`lab-${i}`, pts[i]?.[0] ?? 0, -2.35, text)),
    ];
  }
  const cellW = 12 / values.length;
  return values.flatMap(([text, v], i) => {
    const ratio = Math.abs(v) / max;
    const x = -6 + cellW * (i + 0.5);
    const h = mode === "bars" ? 0.15 + 3.5 * ratio : 2.6;
    const y = mode === "bars" ? -1.9 + h / 2 : 0.1;
    const fill = i === active ? COLORS.yellow : (PALETTE[i % PALETTE.length] ?? COLORS.blue);
    const nodes: SceneNode[] = [
      vizRect([`cell-${i}`, x, y, Math.min(cellW * 0.78, 2.4), h, fill, 0.85]),
    ];
    if (mode === "chain") nodes.push(cloud(i, x, ratio * Math.min(cellW * 0.36, 0.85)));
    nodes.push(vizLabel(`lab-${i}`, x, mode === "bars" ? -2.35 : -1.55, text));
    if (mode === "bars") nodes.push(vizLabel(`val-${i}`, x, y + h / 2 + 0.3, fmt(v)));
    return nodes;
  });
}
export function conceptFactory(paperId: string, arxiv: string, prefix: string, render = vizNodes) {
  return (spec: ConceptSpec): ConceptViz => {
    const [[slug, title, concept], [citation, mode, paramSpec], explanation, tex, series] = spec;
    const [key, label, min, max, def, paramTex] = paramSpec;
    const param: ParamDef = {
      key,
      label,
      min,
      max,
      step: (max - min) / 100,
      default: def,
      tex: paramTex,
    };
    const id = `concept-${prefix}-${slug}`;
    const readout = (p: Record<string, number>) => `${paramTex} = ${fmt(num(p, key), 3)}`;
    const template = defineTemplate({
      id,
      title,
      description: explanation,
      params: [param],
      duration: DURATION,
      texLabels: (p) => [tex, readout(p), `\\text{${concept}}`],
      build: (p, t) =>
        baseScene(
          id,
          title,
          BOUNDS,
          DURATION,
          true,
          [param],
          [
            texLabel("title", -7.7, 4.15, `\\text{${title}}`, COLORS.fg, 20),
            texLabel("cite", 3.4, 4.15, `\\text{${citation} · arXiv:${arxiv}}`, COLORS.muted, 14),
            texLabel("formula", -7.7, 3.5, tex, COLORS.blue, 17),
            ...render(mode, series(num(p, key), t / DURATION), t / DURATION),
            ...wrapText(explanation).map((line, i) =>
              vizLabel(`why-${i}`, 0, -3.2 - i * 0.42, line),
            ),
            texLabel("readout", -7.7, -4.2, readout(p), COLORS.yellow, 15),
          ],
        ),
    });
    return { id, paperId, arxiv, title, concept, explanation, citation, template };
  };
}
const defineDiffusion = conceptFactory("ddpm", "2006.11239", "diffusion");
export const diffusionConcepts: readonly ConceptViz[] = (
  [
    [
      ["forward-chain", "Forward Markov noising chain", "Fixed Gaussian Markov chain"],
      ["§2, p.2, Eq.(2)", "chain", ["beta", "Noise beta", 0.001, 0.1, 0.02, "\\beta"]],
      "Each step keeps sqrt(1-beta) of the signal and adds sqrt(beta) fresh Gaussian noise.",
      "q(x_t\\mid x_{t-1})=\\mathcal{N}(\\sqrt{1-\\beta_t}x_{t-1},\\beta_t I)",
      (v) =>
        [0, 1, 2, 3, 4].map((i) => [`x${i * 25}`, Math.sqrt(1 - Math.pow(1 - v, 25 * i))] as const),
    ],
    [
      ["closed-form-jump", "Closed-form jump to x_t", "Sampling x_t directly from x_0"],
      ["§2, p.2, Eq.(4)", "curve", ["betaMax", "Beta max", 0.005, 0.08, 0.02, "\\beta_T"]],
      "Alpha-bar collapses all T noising steps into one Gaussian around a shrunk x_0.",
      "q(x_t\\mid x_0)=\\mathcal{N}(\\sqrt{\\bar\\alpha_t}x_0,(1-\\bar\\alpha_t)I)",
      (v) =>
        labeled([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000], (t) => alphaBarAt(v, t)),
    ],
    [
      ["beta-schedule-snr", "Linear beta schedule and SNR", "Signal-to-noise ratio collapse"],
      ["§4, p.5", "curve", ["betaMax", "Beta max", 0.005, 0.08, 0.02, "\\beta_T"]],
      "Beta grows linearly 1e-4 to 0.02 over T=1000, driving SNR at x_T near zero.",
      "\\beta_1=10^{-4}\\to\\beta_T=0.02,\\ \\mathrm{SNR}_t=\\bar\\alpha_t/(1-\\bar\\alpha_t)",
      (v) =>
        labeled([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000], (t) =>
          Math.log10(alphaBarAt(v, t) / (1 - alphaBarAt(v, t))),
        ),
    ],
    [
      ["variational-bound", "Variational bound decomposition", "ELBO split into L_T, L_{t-1}, L_0"],
      ["§2-3, p.3, Eq.(5)", "bars", ["steps", "Steps T", 100, 1000, 1000, "T"]],
      "Training minimizes L_T plus per-step KL terms L_{t-1} plus decoder term L_0.",
      "L=L_T+\\sum_{t>1}L_{t-1}+L_0",
      (v) =>
        [
          ["L_T≈0", 0.02],
          ["Σ L_{t-1}", 0.35 + 0.55 * (v / 1000)],
          ["L_0", 0.35],
        ] as const,
    ],
    [
      [
        "tractable-posterior",
        "Tractable forward posterior",
        "Gaussian posterior q(x_{t-1}|x_t,x_0)",
      ],
      ["§3.2, p.3, Eqs.(6)-(7)", "bars", ["tFrac", "t / T", 0.05, 0.95, 0.5, "t/T"]],
      "Conditioned on x_0 the reverse step is a known Gaussian, so KL terms are closed form.",
      "q(x_{t-1}\\mid x_t,x_0)=\\mathcal{N}(\\tilde\\mu_t,\\tilde\\beta_t I)",
      (v) =>
        [
          ["w(x_t)", (0.995 * (1 - Math.pow(0.99, 200 * v - 1))) / (1 - Math.pow(0.99, 200 * v))],
          ["β̃/β", (1 - Math.pow(0.99, 200 * v - 1)) / (1 - Math.pow(0.99, 200 * v))],
          ["√ᾱ_t", Math.sqrt(Math.pow(0.99, 200 * v))],
        ] as const,
    ],
    [
      [
        "epsilon-prediction",
        "Epsilon-prediction parameterization",
        "Predicting noise instead of the mean",
      ],
      ["§3.2, p.4, Eq.(11)", "bars", ["tFrac", "t / T", 0.05, 0.95, 0.5, "t/T"]],
      "The network predicts the added noise epsilon; the reverse mean is rebuilt from it.",
      "\\mu_\\theta=\\frac{1}{\\sqrt{\\alpha_t}}\\left(x_t-\\frac{\\beta_t}{\\sqrt{1-\\bar\\alpha_t}}\\epsilon_\\theta\\right)",
      (v) =>
        [
          ["signal √ᾱ", Math.sqrt(alphaBarAt(0.02, 1000 * v))],
          ["noise √(1-ᾱ)", Math.sqrt(1 - alphaBarAt(0.02, 1000 * v))],
        ] as const,
    ],
    [
      ["simplified-objective", "Simplified training objective", "Dropping the variational weight"],
      ["§3.4, pp.4-5, Eq.(14)", "curve", ["betaMax", "Beta max", 0.005, 0.08, 0.02, "\\beta_T"]],
      "L_simple drops the Eq.(12) weight, emphasizing small-t denoising and sample quality.",
      "L_{\\mathrm{simple}}=\\mathbb{E}\\|\\epsilon-\\epsilon_\\theta(x_t,t)\\|^2",
      (v) =>
        labeled([5, 10, 20, 50, 100, 200, 500, 1000], (t) =>
          Math.log10((0.0001 + ((v - 0.0001) * t) / 1000) / (2 * (1 - alphaBarAt(v, t)))),
        ),
    ],
    [
      ["ancestral-sampling", "Ancestral reverse sampling", "Langevin-like learned denoising chain"],
      ["§3.2, p.4, Alg.2", "chain", ["sigmaScale", "Noise scale sigma", 0, 1.5, 1, "\\sigma"]],
      "Sampling walks x_T to x_0, subtracting predicted noise and adding sigma_t z each step.",
      "x_{t-1}=\\mu_\\theta(x_t,t)+\\sigma_t z,\\ z\\sim\\mathcal{N}(0,I)",
      (v) =>
        [
          ["xT", 0.35 + 0.65 * v],
          ["x750", 0.72 * (0.35 + 0.65 * v)],
          ["x500", 0.48 * (0.35 + 0.65 * v)],
          ["x250", 0.26 * (0.35 + 0.65 * v)],
          ["x0", 0.08 * (0.35 + 0.65 * v)],
        ] as const,
    ],
    [
      [
        "progressive-decompression",
        "Progressive lossy decompression",
        "Rate-distortion over reverse time",
      ],
      ["§4.3, pp.6-7, Figs.5-6", "bars", ["stepsShown", "Reverse steps", 100, 1000, 1000, "T-t"]],
      "Coarse structure arrives at tiny rate; most bits polish imperceptible detail.",
      "\\hat x_0\\ \\text{sharpens as rate}\\to1.78\\ \\text{bits/dim}",
      (v) =>
        [
          [100, 67.6],
          [300, 54.2],
          [500, 38.0],
          [700, 24.4],
          [900, 12.0],
          [1000, 0.95],
        ].map(([t, d]) => [`${t}`, (t ?? 0) <= v ? (d ?? 0) : (d ?? 0) * 0.12] as const),
    ],
    [
      [
        "latent-interpolation",
        "Latent interpolation, coarse to fine",
        "Mixing noised latents before denoising",
      ],
      ["§4.4, p.8, Fig.8", "chain", ["mixSteps", "Diffusion steps", 0, 1000, 500, "t"]],
      "Mixing after more diffusion steps blends coarse semantics; at t=0 it mixes pixels.",
      "x_t^{(\\lambda)}=(1-\\lambda)x_t^A+\\lambda x_t^B",
      (v) =>
        [0, 1, 2, 3, 4].map(
          (i) =>
            [
              `λ=${i / 4}`,
              Math.sqrt(1 - alphaBarAt(0.02, v)) * (0.75 + 0.25 * Math.sin((Math.PI * i) / 4)),
            ] as const,
        ),
    ],
  ] satisfies readonly ConceptSpec[]
).map(defineDiffusion);
