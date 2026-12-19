/* oxlint-disable max-lines -- stream E owns exactly one file per paper and
   must hold 10 concept templates in it; splitting is the integrator's call
   (cf. the max-lines overrides for templates/paper-*.ts in .oxlintrc.json). */
import type { ParamDef, SceneNode } from "@manimize/ir/frame";
import { clamp01, easeInOut } from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num, type Template } from "../types.js";

/**
 * Concept visualizations mined from Liu 2026 (arXiv:2611.38136), "On a
 * complete written proof of the Generalized Riemann Hypothesis for
 * Dirichlet L-Functions" — a CLAIMED proof (698 pp., following Sernau's
 * arrangement of Alpoege's construction), NOT peer-reviewed. Every scene
 * carries that caption; the deep machinery (Parts I-V) is drawn as an
 * honest schematic of the stated bound/identity, never as the proof.
 * Mining notes + citations: docs/concepts/riemann-qwen.md.
 * Original scenes only; pure (params, t) -> SceneIR, deterministic.
 */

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

export interface ConceptSpec {
  readonly slug: string;
  readonly title: string;
  readonly concept: string;
  readonly explanation: string;
  readonly citation: string;
  readonly params: readonly ParamDef[];
  readonly tex: (p: Record<string, number>) => readonly string[];
  readonly build: (p: Record<string, number>, t: number) => SceneNode[];
}

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 8;
export type Pt = readonly [number, number];

/** Eased 0..1 reveal progress for the slice [start, start+span] of t. */
export const reveal = (t: number, start = 0.3, span = 5): number =>
  easeInOut(clamp01((t - start) / span));

export const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;

/** Deterministic 32-bit hash -> [0,1); schematic scatter without RNG state. */
export function hash01(a: number, b: number): number {
  let h = Math.imul(a + 1, 2654435761) ^ Math.imul(b + 7, 2246822519);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  opacity = 1,
): SceneNode => ({
  id,
  kind: "rect",
  at: [x, y],
  width,
  height,
  style: { fill, opacity, stroke: COLORS.muted, width: 0.6 },
});

export const seg = (
  id: string,
  from: Pt,
  to: Pt,
  stroke: string,
  width = 2,
  opacity = 1,
): SceneNode => ({ id, kind: "line", from, to, style: { stroke, width, opacity } });

export const plot = (
  id: string,
  points: readonly Pt[],
  stroke: string,
  width = 2.5,
  opacity = 1,
): SceneNode => ({ id, kind: "plot", points, style: { stroke, width, opacity } });

export const dot = (id: string, at: Pt, fill: string, radius = 5, opacity = 1): SceneNode => ({
  id,
  kind: "point",
  at,
  radius,
  style: { fill, opacity },
});

export const text = (
  id: string,
  x: number,
  y: number,
  str: string,
  color: string = COLORS.fg,
  fontSize = 15,
  align: "left" | "center" | "right" = "left",
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text: str,
  align,
  style: { fill: color, fontSize },
});

/** Sample fn over [x0,x1] (n+1 pts, truncated by reveal u) into screen pts. */
export function curve(
  fn: (x: number) => number,
  x0: number,
  x1: number,
  n: number,
  mapX: (x: number) => number,
  mapY: (y: number) => number,
  u = 1,
): Pt[] {
  const pts: Pt[] = [];
  const upto = Math.max(1, Math.floor(n * clamp01(u)));
  for (let i = 0; i <= upto; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    pts.push([mapX(x), mapY(fn(x))]);
  }
  return pts;
}

export const slider = (
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  def: number,
  tex: string,
): ParamDef => ({ key, label, min, max, step, default: def, tex });

/**
 * Factory shared by both papers of stream E: wraps a ConceptSpec into a
 * ConceptViz whose template always renders the paper caption (honesty
 * line) under the scene and appends texNote to its KaTeX labels.
 */
export function conceptFactory(
  paperId: string,
  arxiv: string,
  idPrefix: string,
  caption: string,
  texNote: string,
  captionColor: string = COLORS.red,
): (spec: ConceptSpec) => ConceptViz {
  return (spec) => {
    const id = `${idPrefix}-${spec.slug}`;
    const template = defineTemplate({
      id,
      title: spec.title,
      description: `${spec.explanation} (${spec.citation})`,
      params: spec.params,
      duration: DURATION,
      loop: true,
      texLabels: (p) => [...spec.tex(p), texNote],
      build: (p, t) =>
        scene(id, spec.title, spec.params, [
          ...spec.build(p, t),
          text("caption", 0, -4.22, caption, captionColor, 13.5, "center"),
        ]),
    });
    return {
      id,
      paperId,
      arxiv,
      title: spec.title,
      concept: spec.concept,
      explanation: spec.explanation,
      citation: spec.citation,
      template,
    };
  };
}

/** Wrap spec nodes into a SceneIR; params must be the template's own. */
const scene = (id: string, title: string, params: readonly ParamDef[], nodes: SceneNode[]) =>
  baseScene(id, title, BOUNDS, DURATION, true, params, nodes);

/* ------------------------------------------------------------------ */
/* The 10 Riemann concepts (spec.build returns nodes; the factory     */
/* wraps them in baseScene with the caption).                          */
/* ------------------------------------------------------------------ */

const CAPTION =
  "Liu 2026 (arXiv:2611.38136): CLAIMED complete GRH proof — not peer-reviewed. Schematic.";
const make = conceptFactory(
  "grh-dirichlet",
  "2611.38136",
  "concept-riemann",
  CAPTION,
  "\\text{claimed proof (Liu 2026) — not peer-reviewed}",
);

const concept = make;

export const heading = (str: string): SceneNode =>
  texLabel("title", -7.7, 4.05, str, COLORS.fg, 20);

/* 1 — The statement: every nontrivial zero of every L(s,chi) on Re=1/2. */
const grhStatement = concept({
  slug: "grh-statement",
  title: "GRH: all L(s,χ) zeros on Re(s)=½",
  concept: "Generalized Riemann hypothesis for Dirichlet L-functions",
  explanation:
    "For every modulus q and character χ, L(s,χ) has no zero with Re(s)>½ (pole at s=1 allowed), so every zero in the strip lies on Re(s)=½.",
  citation: "Theorem 1.1, §1 Introduction, p.11",
  params: [slider("chars", "Characters shown", 1, 6, 1, 4, "q")],
  tex: (p) => [
    `L(s,\\chi)=0,\\ 0<\\mathrm{Re}(s)<1 \\Rightarrow \\mathrm{Re}(s)=\\tfrac12\\quad (${fmt(num(p, "chars"), 0)}\\ \\text{characters})`,
    "\\chi \\bmod 1:\\ L(s,1)=\\zeta(s)\\ \\text{(classical RH)}",
  ],
  build: (p, t) => {
    const chars = Math.round(num(p, "chars"));
    const u = reveal(t);
    const reX = (re: number) => -6.4 + re * 9.6;
    const nodes: SceneNode[] = [
      heading(
        "\\text{GRH: every zero of every } L(s,\\chi) \\text{ on } \\mathrm{Re}(s)=\\tfrac12",
      ),
      rect("strip", reX(0.5), -0.2, reX(1) - reX(0), 6.6, COLORS.blue, 0.16),
      seg("crit", [reX(0.5), -3.5], [reX(0.5), 3.1], COLORS.yellow, 2.5),
      seg("axis", [reX(-0.15), -3.5], [reX(1.25), -3.5], COLORS.muted, 1),
      texLabel("strip-l", reX(0) + 0.15, 2.8, "0<\\mathrm{Re}(s)<1", COLORS.blue, 15),
      texLabel("crit-l", reX(0.5) + 0.2, -3.2, "\\mathrm{Re}(s)=\\tfrac12", COLORS.yellow, 15),
      texLabel("pole", reX(1) + 0.15, 2.8, "\\text{pole } s=1\\ (\\chi_0)", COLORS.red, 15),
      dot("pole-dot", [reX(1), 2.45], COLORS.red, 6),
    ];
    const palette = [
      COLORS.yellow,
      COLORS.green,
      COLORS.pink,
      COLORS.purple,
      COLORS.orange,
      COLORS.blue,
    ];
    for (let c = 0; c < chars; c++) {
      for (let i = 0; i < 7; i++) {
        const y = -3 + i * 0.92 + (hash01(c, i) - 0.5) * 0.3;
        const lit = u * 7 > i;
        nodes.push(
          dot(
            `z-${c}-${i}`,
            [reX(0.5) + (c - (chars - 1) / 2) * 0.22, y],
            palette[c % palette.length] ?? COLORS.yellow,
            lit ? 5.5 : 3,
            lit ? 1 : 0.35,
          ),
        );
      }
      nodes.push(
        text(
          `chi-${c}`,
          reX(0.5) + (c - (chars - 1) / 2) * 0.22,
          3.35,
          `χ${c + 1}`,
          palette[c % palette.length] ?? COLORS.fg,
          13,
          "center",
        ),
      );
    }
    nodes.push(text("note", 4.6, -1.2, "one line,\nall characters", COLORS.muted, 15));
    return nodes;
  },
});

/* 2 — The one-sided prime-remainder bound everything reduces to. */
const primeRemainder = concept({
  slug: "prime-remainder-bound",
  title: "Prime remainder R(x) ≤ C·x^(−½+δ)",
  concept: "One-sided weighted prime-remainder estimate",
  explanation:
    "GRH is reduced to a one-sided bound on a Λ-weighted prime remainder over n≡1 mod q₀=18480q: R(x) must stay below C·x^(−½+δ), however far it dips below.",
  citation: "§1, p.11; remainder defined §2.1, p.13",
  params: [slider("delta", "Tolerance δ", 0, 0.4, 0.02, 0.1, "\\delta")],
  tex: (p) => [
    `R_{d,q_0}(x) \\le C\\,x^{-1/2+\\delta},\\quad \\delta=${fmt(num(p, "delta"))},\\ q_0=18480q`,
    "R_{d,q_0}(x)=\\sum_{\\substack{n\\le x\\\\ n\\equiv1\\,(q_0)}}\\Lambda(n)(1-\\chi_d(n))(n^{-1}-x^{-1})-\\tfrac{\\log x}{\\varphi(q_0)}-c_{d,q_0}",
  ],
  build: (p, t) => {
    const delta = num(p, "delta");
    const u = reveal(t);
    // x-axis: log10 x in [1,6]; y: value in [-0.35, 0.45].
    const mx = (lx: number) => -7 + ((lx - 1) / 5) * 14;
    const my = (v: number) => -0.4 + v * 7;
    const envelope = (lx: number) => 1.6 * 10 ** (lx * (-0.5 + delta));
    const remainder = (lx: number) =>
      envelope(lx) * (0.55 * Math.sin(lx * 5.1) + 0.3 * Math.sin(lx * 11.7 + 1.3)) - 0.02;
    return [
      heading("\\text{One-sided bound: } R_{d,q_0}(x) \\le C x^{-1/2+\\delta}"),
      seg("zero", [mx(1), my(0)], [mx(6), my(0)], COLORS.muted, 1),
      plot("env", curve(envelope, 1, 6, 90, mx, my, u), COLORS.red, 2.5),
      plot("rem", curve(remainder, 1, 6, 160, mx, my, u), COLORS.orange, 2.5),
      texLabel(
        "env-l",
        2.2,
        my(envelope(4.4)) + 0.45,
        "C x^{-1/2+\\delta}\\ \\text{(ceiling)}",
        COLORS.red,
        16,
      ),
      texLabel(
        "rem-l",
        -6.6,
        -2.6,
        "R_{d,q_0}(x)\\ \\text{(schematic oscillation)}",
        COLORS.orange,
        16,
      ),
      text(
        "note",
        -6.6,
        -3.25,
        "only the ceiling matters: dipping below is free (one-sided)",
        COLORS.muted,
        14,
      ),
      texLabel("x-l", 6.2, my(0) - 0.55, "\\log_{10} x", COLORS.muted, 15),
    ];
  },
});

/* 3 — Mellin criterion: positivity of h(x)=x^(β−1)−R(x) excludes zeros. */
const mellinCriterion = concept({
  slug: "mellin-criterion",
  title: "Mellin criterion excludes a zero ρ",
  concept: "One-sided Mellin-transform zero criterion",
  explanation:
    "If twists are zero-free in β≤Re(s)≤1, |Im(s)|≤H₀ and R(x)≤x^(β−1), positivity of the Mellin transform of h(x)=x^(β−1)−R(x) forbids any untwisted zero with Re(ρ)>β.",
  citation: "Lemma 46.1, §46.1, pp.625–626; setup §2.1, pp.13–14",
  params: [slider("beta", "β (rectangle edge)", 0.55, 0.95, 0.01, 0.7, "\\beta")],
  tex: (p) => [
    `\\beta=${fmt(num(p, "beta"))}:\\quad R(x)\\le x^{\\beta-1},\\ h(x)=x^{\\beta-1}-R(x)\\ge0`,
    "\\mathrm{Res}_{s=\\rho} M_R(s)=\\frac{\\sum_\\chi \\mathrm{ord}_\\rho F_\\chi}{\\varphi\\,\\rho(1-\\rho)}>0\\ \\text{— contradiction}",
  ],
  build: (p, t) => {
    const beta = num(p, "beta");
    const u = reveal(t, 1.2, 4.5);
    const reX = (re: number) => -7 + re * 11;
    const imY = (im: number) => im * 0.32;
    const rho: Pt = [reX(0.8), imY(4.2)];
    const nodes: SceneNode[] = [
      heading(
        "\\text{Mellin criterion: positivity forbids } \\rho \\text{ with } \\mathrm{Re}(\\rho)>\\beta",
      ),
      rect("strip", reX(0.5), 0, reX(1) - reX(0), 6.4, COLORS.blue, 0.1),
      rect("rect", (reX(beta) + reX(1)) / 2, 0, reX(1) - reX(beta), 5.1, COLORS.red, 0.16),
      seg("crit", [reX(0.5), -3.2], [reX(0.5), 3.2], COLORS.yellow, 2),
      seg("beta-l", [reX(beta), -2.55], [reX(beta), 2.55], COLORS.red, 2),
      texLabel(
        "rect-l",
        reX(beta) + 0.15,
        2.75,
        "\\beta\\le\\mathrm{Re}(s)\\le1,\\ |\\mathrm{Im}(s)|\\le H_0",
        COLORS.red,
        15,
      ),
      texLabel("crit-l", reX(0.5) - 1.7, -3.05, "\\mathrm{Re}(s)=\\tfrac12", COLORS.yellow, 15),
      dot("rho", rho, COLORS.pink, 7, 1 - 0.75 * u),
      texLabel("rho-l", rho[0] + 0.3, rho[1] + 0.15, "\\rho\\ ?", COLORS.pink, 17),
    ];
    if (u > 0.05) {
      const s = 0.42 * u;
      nodes.push(
        seg("x1", [rho[0] - s, rho[1] - s], [rho[0] + s, rho[1] + s], COLORS.red, 3),
        seg("x2", [rho[0] - s, rho[1] + s], [rho[0] + s, rho[1] - s], COLORS.red, 3),
      );
    }
    nodes.push(
      text(
        "note",
        3.4,
        -2.2,
        beta < 0.8
          ? "ρ inside the excluded zone:\nresidue > 0 vs h ≥ 0"
          : "slide β left of Re(ρ)=0.8\nto exclude this zero",
        COLORS.muted,
        14,
      ),
    );
    return nodes;
  },
});

/* 4 — Quadratic twist χ_d(n)=(n/d): the weight (1−χ_d(n)) ∈ {0,1,2}. */
const PRIMES_D = [5, 13, 17, 29, 37] as const;
function legendre(n: number, d: number): number {
  const a = ((n % d) + d) % d;
  if (a === 0) return 0;
  let r = 1;
  let base = a;
  let e = (d - 1) / 2;
  while (e > 0) {
    if (e % 2 === 1) r = (r * base) % d;
    base = (base * base) % d;
    e = Math.floor(e / 2);
  }
  return r === 1 ? 1 : -1;
}
const quadraticTwist = concept({
  slug: "quadratic-twist",
  title: "Quadratic twist χ_d(n) = (n/d)",
  concept: "Twist selection by a prime d in a prescribed class",
  explanation:
    "A prime d≡q₀/2−1 (mod q₀) defines χ_d(n)=(n/d); the weight 1−χ_d(n)∈{0,1,2} kills residue squares, and d is chosen so all twists are zero-free in the rectangle.",
  citation: "§1, p.11; §2.1, p.13; twist choice §46.2, p.627",
  params: [slider("dIdx", "Prime d (index)", 0, 4, 1, 2, "d")],
  tex: (p) => {
    const d = PRIMES_D[Math.round(num(p, "dIdx"))] ?? 17;
    return [
      `\\chi_d(n)=\\left(\\tfrac{n}{d}\\right),\\quad d=${d}\\ \\text{(toy prime; paper: } d\\equiv \\tfrac{q_0}{2}-1 \\bmod q_0)`,
      "1-\\chi_d(n)\\in\\{0,1,2\\}:\\ \\text{squares killed, non-squares doubled}",
    ];
  },
  build: (p, t) => {
    const d = PRIMES_D[Math.round(num(p, "dIdx"))] ?? 17;
    const u = reveal(t, 0.2, 4);
    const nodes: SceneNode[] = [
      heading(`\\chi_d(n)=\\left(\\tfrac{n}{${d}}\\right)\\text{: weight } 1-\\chi_d(n)`),
    ];
    const cols = 16;
    for (let n = 1; n <= 48; n++) {
      const v = legendre(n, d);
      const x = -7 + ((n - 1) % cols) * 0.88;
      const y = 2.5 - Math.floor((n - 1) / cols) * 0.95;
      const shown = u * 48 >= n;
      const color = v === 1 ? COLORS.blue : v === -1 ? COLORS.orange : COLORS.muted;
      nodes.push(
        rect(`cell-${n}`, x, y, 0.76, 0.8, color, shown ? 0.55 : 0.12),
        text(`n-${n}`, x, y + 0.12, `${n}`, COLORS.fg, 11, "center"),
        text(`w-${n}`, x, y - 0.22, `${1 - v}`, COLORS.fg, 12, "center"),
      );
    }
    nodes.push(
      text("leg1", -7.4, -1.5, "blue: χ=+1 → weight 0", COLORS.blue, 14),
      text("leg2", -7.4, -2.05, "orange: χ=−1 → weight 2", COLORS.orange, 14),
      text("leg3", -7.4, -2.6, "grey: d | n → weight 1", COLORS.muted, 14),
      text(
        "note",
        0.6,
        -2.05,
        "real Legendre symbols, computed live;\nonly d is shrunk to toy size",
        COLORS.muted,
        14,
      ),
    );
    return nodes;
  },
});

/* 5 — Covolume sandwich: upper (Part III) vs lower (Part V) Gram bounds. */
const covolumeSandwich = concept({
  slug: "covolume-sandwich",
  title: "Covolume sandwich squeezes R",
  concept: "Upper vs lower Gram-determinant (covolume) comparison",
  explanation:
    "The same automorphic family gets an upper covolume bound Cov(y)≤n(A−mR+L) and a lower bound D(A−3L)≤…; squeezing them forces mR small, hence the prime-remainder bound.",
  citation: "§1 Parts III+V, p.12; estimate §45, p.624",
  params: [slider("err", "Error scale L", 0.02, 0.5, 0.01, 0.15, "L")],
  tex: (p) => [
    `\\mathrm{Cov}(y)\\le n(A-mR+L),\\quad L=${fmt(num(p, "err"))}`,
    "D(A-3L)\\le n(A-mR+L)+2DI_0\\ \\Rightarrow\\ mR\\ \\text{small}",
  ],
  build: (p, t) => {
    const err = num(p, "err");
    const u = reveal(t);
    const mx = (m: number) => -7 + (m / 10) * 13.4;
    const my = (v: number) => -2.9 + v * 5.6;
    const upper = (m: number) => 0.92 - 0.045 * m + err * 0.5;
    const lower = (m: number) => 0.18 + 0.045 * m - err * 0.5;
    const nodes: SceneNode[] = [
      heading("\\text{Covolume sandwich: two bounds, one family}"),
      seg("axis", [mx(0), my(0)], [mx(10), my(0)], COLORS.muted, 1),
      plot("upper", curve(upper, 0, 10, 60, mx, my, u), COLORS.blue, 3),
      plot("lower", curve(lower, 0, 10, 60, mx, my, u), COLORS.green, 3),
      texLabel(
        "up-l",
        -6.8,
        my(upper(0)) + 0.35,
        "\\text{upper: } n(A-mR+L)\\ \\text{(Part III)}",
        COLORS.blue,
        15,
      ),
      texLabel(
        "lo-l",
        -6.8,
        my(lower(0)) - 0.55,
        "\\text{lower: periods + product formula (Part V)}",
        COLORS.green,
        15,
      ),
      texLabel("m-l", 5.6, my(0) - 0.5, "m\\ \\text{(theta-chain length)}", COLORS.muted, 15),
    ];
    const mStar = Math.min(10, Math.max(0, (0.74 + err) / 0.09));
    if (u > 0.6 && mStar < 10) {
      nodes.push(
        seg(
          "squeeze",
          [mx(mStar), my(lower(mStar))],
          [mx(mStar), my(upper(mStar))],
          COLORS.yellow,
          3,
        ),
        text("sq-l", mx(mStar) + 0.25, 0.1, "squeeze:\nR forced down", COLORS.yellow, 14),
      );
    }
    return nodes;
  },
});

/* 6 — Translated span: n ≥ (1−4/b²)D, almost the whole space. */
const translatedSpan = concept({
  slug: "translated-span",
  title: "Translated span fills (1−4/b²) of V",
  concept: "Large span of translates from moment bounds",
  explanation:
    "Diagonal and mixed orbital moments let one choose translates whose span has dimension n≥(1−4/b²)D — nearly all of the projected target V of dimension D.",
  citation: "§1 Part II, p.12; selection §16.2, p.197",
  params: [slider("b", "Weight parameter b", 2, 12, 0.25, 6, "b")],
  tex: (p) => {
    const b = num(p, "b");
    return [
      `n\\ge\\left(1-\\tfrac{4}{b^2}\\right)D,\\quad b=${fmt(b, 2)}\\Rightarrow n/D\\ge${fmt(1 - 4 / (b * b), 3)}`,
      "\\text{diagonal moment large, mixed correlations small}",
    ];
  },
  build: (p, t) => {
    const b = num(p, "b");
    const frac = 1 - 4 / (b * b);
    const u = reveal(t, 0.2, 4.5);
    const D = 96;
    const filled = Math.round(frac * D * u);
    const nodes: SceneNode[] = [
      heading("\\text{Translates span almost everything: } n\\ge(1-4/b^2)D"),
    ];
    for (let i = 0; i < D; i++) {
      const x = -7.2 + (i % 16) * 0.92;
      const y = 2.6 - Math.floor(i / 16) * 0.82;
      const on = i < filled;
      nodes.push(
        rect(`cell-${i}`, x, y, 0.8, 0.7, on ? COLORS.green : COLORS.muted, on ? 0.75 : 0.14),
      );
    }
    nodes.push(
      texLabel(
        "frac",
        -7.4,
        -2.9,
        `n/D \\ge ${fmt(frac, 3)}\\quad (b=${fmt(b, 2)};\\ \\text{grid } D=${D}\\ \\text{toy})`,
        COLORS.green,
        16,
      ),
      text("note", 1.2, -2.9, "missing sliver shrinks like 4/b²", COLORS.muted, 14),
    );
    return nodes;
  },
});

/* 7 — Theta chain + measured seesaw: lifts climb ranks, two sides agree. */
const thetaSeesaw = concept({
  slug: "theta-seesaw",
  title: "Theta lifts and the measured seesaw",
  concept: "Consecutive theta lifts identified by a seesaw identity",
  explanation:
    "A chain of m theta lifts climbs unitary groups of growing rank; the measured seesaw (Siegel–Weil) identifies lifts of the translated images so norms can be compared.",
  citation: "§1 Part III, p.12; seesaw §17.3, p.206; ranks §2.2, p.14",
  params: [slider("steps", "Chain length m", 2, 8, 1, 5, "m")],
  tex: (p) => [
    `m=${fmt(num(p, "steps"), 0)}\\ \\text{lifts}:\\ \\mathrm{rank}\\,Y_j=r+jt,\\ \\mathrm{rank}\\,X_j=k+j(t+1)`,
    "\\text{seesaw: period on one side } = \\text{ period on the other}",
  ],
  build: (p, t) => {
    const m = Math.round(num(p, "steps"));
    const u = reveal(t, 0.2, 5);
    const nodes: SceneNode[] = [heading("\\text{Theta chain: lifts climb, seesaw balances}")];
    for (let j = 0; j < m; j++) {
      const x = -6.6 + j * (13.2 / Math.max(1, m - 1 || 1));
      const h = 1 + j * 0.55;
      const shown = u * m > j;
      nodes.push(
        rect(`lift-${j}`, x, -2.6 + h / 2, 1.15, h, COLORS.purple, shown ? 0.7 : 0.15),
        text(`rank-${j}`, x, -3.05, `j=${j}`, COLORS.muted, 12, "center"),
      );
      if (j > 0) {
        const px = -6.6 + (j - 1) * (13.2 / Math.max(1, m - 1 || 1));
        nodes.push(
          seg(
            `arrow-${j}`,
            [px + 0.6, -2.6 + (1 + (j - 1) * 0.55)],
            [x - 0.6, -2.6 + h],
            COLORS.yellow,
            2,
            shown ? 1 : 0.2,
          ),
        );
      }
    }
    const tilt = Math.sin(t * 1.4) * 0.06 * (1 - u * 0.7);
    nodes.push(
      seg("beam", [-3.4, 2.5 + tilt * 3.4], [3.4, 2.5 - tilt * 3.4], COLORS.orange, 4),
      seg("fulcrum", [0, 2.5], [0, 1.7], COLORS.muted, 3),
      text("side-a", -3.4, 3.05, "lift of translates", COLORS.orange, 14, "center"),
      text("side-b", 3.4, 3.05, "period / covolume", COLORS.orange, 14, "center"),
      text(
        "note",
        0,
        1.25,
        "beam settles: the two sides are the same number",
        COLORS.muted,
        14,
        "center",
      ),
    );
    return nodes;
  },
});

/* 8 — Orbital moments: diagonal vs mixed, Schur's test. */
const orbitalMoments = concept({
  slug: "orbital-moments",
  title: "Orbital moments: diagonal vs mixed",
  concept: "Diagonal/mixed moment bounds and Schur's test",
  explanation:
    "Orbital integrals bound the Gram matrix of translates: diagonal entries are large, off-diagonal correlations are controlled, and Schur's test turns row sums into an operator-norm bound.",
  citation: "§9, p.73 (diagonal §9.2, mixed §9.3); Schur §15, p.177",
  params: [slider("rho", "Off-diagonal correlation", 0, 0.9, 0.02, 0.25, "\\rho")],
  tex: (p) => [
    `\\langle T_i,T_j\\rangle:\\ \\text{diag}\\approx1,\\ |\\text{off-diag}|\\lesssim\\rho=${fmt(num(p, "rho"))}`,
    "\\|A\\|\\le\\sqrt{(\\max_i\\sum_j|a_{ij}|)(\\max_j\\sum_i|a_{ij}|)}\\ \\text{(Schur)}",
  ],
  build: (p, t) => {
    const rho = num(p, "rho");
    const u = reveal(t, 0.2, 4.5);
    const N = 12;
    const nodes: SceneNode[] = [
      heading("\\text{Gram matrix of translates: bright diagonal, dim elsewhere}"),
    ];
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const v = i === j ? 1 : rho * (0.35 + 0.65 * hash01(i, j));
        const x = -6.9 + j * 0.62;
        const y = 2.9 - i * 0.5;
        nodes.push(
          rect(
            `g-${i}-${j}`,
            x,
            y,
            0.54,
            0.43,
            i === j ? COLORS.yellow : COLORS.blue,
            (0.08 + 0.85 * v) * Math.min(1, u * 1.6),
          ),
        );
      }
    }
    const rowSum = 1 + (N - 1) * rho * 0.675;
    nodes.push(
      texLabel("schur", 1.4, 2.2, `\\text{row sum}\\approx${fmt(rowSum, 1)}`, COLORS.fg, 17),
      text(
        "note",
        1.4,
        1.4,
        rho < 0.45
          ? "correlations small:\ntranslates nearly orthogonal,\nspan is large"
          : "correlations large:\nSchur bound weakens,\nspan argument strains",
        COLORS.muted,
        14,
      ),
      texLabel("diag-l", 1.4, -1.6, "\\text{diagonal moment (\\S9.2)}", COLORS.yellow, 15),
      texLabel("mix-l", 1.4, -2.25, "\\text{mixed moment (\\S9.3)}", COLORS.blue, 15),
    );
    return nodes;
  },
});

/* 9 — Selmer lengths: polynomial bound on cocycle modules. */
const selmerBounds = concept({
  slug: "selmer-bounds",
  title: "Selmer lengths grow at most polynomially",
  concept: "Selmer/cocycle length bounds via Galois representations",
  explanation:
    "Hecke systems give Galois representations whose Selmer cocycle modules have lengths bounded polynomially in the twist — the arithmetic control that lets Part V pick one good twist.",
  citation: "§1 Part IV, p.12; §24, p.297; §25, p.310; crystalline §29.1, p.339",
  params: [slider("exp", "Bound exponent", 0.5, 3, 0.1, 1.5, "a")],
  tex: (p) => [
    `\\mathrm{length}\\,H^1_{\\mathrm{Sel}}\\le C(1+k)^{a},\\quad a=${fmt(num(p, "exp"), 1)}`,
    "\\text{crystalline colength bounds the local defects}",
  ],
  build: (p, t) => {
    const a = num(p, "exp");
    const u = reveal(t);
    const mx = (k: number) => -7 + (k / 12) * 13.6;
    const bound = (k: number) => 0.55 * (1 + k) ** a;
    const my = (v: number) => -3 + (v / bound(12)) * 6.2;
    const nodes: SceneNode[] = [
      heading("\\text{Selmer lengths under a polynomial ceiling}"),
      seg("axis", [mx(0), my(0)], [mx(12), my(0)], COLORS.muted, 1),
      plot("bound", curve(bound, 0, 12, 70, mx, my, u), COLORS.red, 3),
      texLabel("bound-l", 2.6, 2.9, "C(1+k)^a", COLORS.red, 17),
      texLabel("k-l", 5.4, my(0) - 0.55, "k\\ \\text{(twist index)}", COLORS.muted, 15),
    ];
    for (let k = 0; k <= 12; k++) {
      const len = bound(k) * (0.25 + 0.6 * hash01(k, 31));
      const shown = u * 13 > k;
      nodes.push(
        rect(
          `bar-${k}`,
          mx(k),
          (my(0) + my(len)) / 2,
          0.62,
          Math.abs(my(len) - my(0)),
          COLORS.purple,
          shown ? 0.8 : 0.12,
        ),
        dot(`tip-${k}`, [mx(k), my(len)], COLORS.pink, 4, shown ? 1 : 0.2),
      );
    }
    nodes.push(
      text(
        "note",
        -7.4,
        -3.7,
        "bars: schematic lengths, always under the ceiling",
        COLORS.muted,
        13.5,
      ),
    );
    return nodes;
  },
});

/* 10 — Product formula: local log-heights sum to zero over all places. */
const productFormula = concept({
  slug: "product-formula",
  title: "Product formula: local heights cancel",
  concept: "Product formula over places balancing determinant factors",
  explanation:
    "Determinant factors are estimated place by place (finite, ramified, complex embeddings); the product formula — local log-heights summing to zero — glues them into the global lower bound.",
  citation: "§23, p.294; applied §1 Part V, p.12 and §45, p.624",
  params: [slider("places", "Places shown", 4, 14, 1, 9, "v")],
  tex: (p) => [
    `\\prod_v |x|_v = 1\\quad\\Longleftrightarrow\\quad \\sum_v \\log|x|_v = 0\\quad (${fmt(num(p, "places"), 0)}\\ \\text{places})`,
    "\\text{upper at most places } + \\text{ lower at one } \\Rightarrow \\text{ global bound}",
  ],
  build: (p, t) => {
    const places = Math.round(num(p, "places"));
    const u = reveal(t, 0.2, 5);
    // Deterministic local log-heights, recentered so they sum to exactly 0.
    const raw = Array.from({ length: places }, (_, i) => (hash01(i, 77) - 0.42) * 2.4);
    const mean = raw.reduce((s, v) => s + v, 0) / places;
    const vals = raw.map((v) => v - mean);
    const mx = (i: number) => -7 + (i / Math.max(1, places - 1)) * 14;
    const my = (v: number) => 0.1 + v * 1.35;
    const nodes: SceneNode[] = [
      heading("\\text{Product formula: } \\sum_v \\log|\\cdot|_v = 0"),
      seg("zero", [mx(0) - 0.4, my(0)], [mx(places - 1) + 0.4, my(0)], COLORS.muted, 1.5),
    ];
    let cum = 0;
    const cumPts: Pt[] = [[mx(0) - 0.4, my(0)]];
    vals.forEach((v, i) => {
      const shown = u * places > i;
      nodes.push(
        rect(
          `bar-${i}`,
          mx(i),
          (my(0) + my(v)) / 2,
          0.66,
          Math.abs(my(v) - my(0)),
          v >= 0 ? COLORS.green : COLORS.red,
          shown ? 0.8 : 0.12,
        ),
        text(
          `v-${i}`,
          mx(i),
          -3.15,
          i === places - 1 ? "∞" : `v${i + 1}`,
          COLORS.muted,
          12,
          "center",
        ),
      );
      cum += v;
      cumPts.push([mx(i), my(cum * (u * places > i ? 1 : 0))]);
    });
    nodes.push(
      plot("cum", cumPts, COLORS.yellow, 2.5),
      texLabel("cum-l", 3.4, 3.1, "\\text{cumulative sum returns to } 0", COLORS.yellow, 16),
      text("note", -7.4, 3.1, "green/red: local log-heights (schematic)", COLORS.muted, 13.5),
    );
    return nodes;
  },
});

export const riemannConcepts: readonly ConceptViz[] = [
  grhStatement,
  primeRemainder,
  mellinCriterion,
  quadraticTwist,
  covolumeSandwich,
  translatedSpan,
  thetaSeesaw,
  orbitalMoments,
  selmerBounds,
  productFormula,
];
