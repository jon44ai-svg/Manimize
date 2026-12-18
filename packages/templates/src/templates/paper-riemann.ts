import type { SceneNode } from "@manimize/ir/frame";
import { clamp01, easeInOut } from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * Riemann hypothesis — Liu 2026 (arXiv:2611.38136), a *claimed* complete
 * written proof following Alpoge's Lean formalisation. Machine-checked is
 * not peer-reviewed: the caption in-scene says claimed/unreviewed, always.
 * Left: nontrivial zeros lighting up on the critical line Re(s)=1/2 inside
 * the critical strip. Right: prime staircase pi(x) chasing li(x), with the
 * error pi(x)-li(x) oscillating below — the zeros, via the explicit
 * formula, are the waves that correct the smooth prime distribution.
 */
const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 12;

/** Ordinates gamma of the first nontrivial zeros 1/2 + i*gamma (actual). */
const GAMMAS = [14.13, 21.02, 25.01, 30.42, 32.94, 37.59, 40.92, 43.33] as const;

const PARAMS = [
  { key: "zeros", label: "Zeros shown", min: 1, max: 8, step: 1, default: 8, tex: "N_\\zeta" },
  {
    key: "xMax",
    label: "x max (primes)",
    min: 30,
    max: 200,
    step: 10,
    default: 100,
    tex: "x_{\\max}",
  },
  {
    key: "strip",
    label: "Strip highlight",
    min: 0,
    max: 1,
    step: 0.05,
    default: 0.55,
    tex: "\\alpha_{\\mathrm{strip}}",
  },
] as const;

/* Left panel: Re(s) in [-0.5, 1.5] -> x, Im(s) in [0, 50] -> y. */
const reX = (re: number): number => -7.4 + ((re + 0.5) / 2) * 4;
const imY = (im: number): number => -3.3 + (im / 50) * 6.4;
/* Right panel: x in [0, xMax] -> X; counts normalised by li(xMax). */
const px = (x: number, xMax: number): number => -2.1 + (x / xMax) * 9.6;
const countY = (v: number, vMax: number): number => 0.1 + (v / vMax) * 2.9;

/** Deterministic sieve: primes up to 200. */
function primesUpTo(n: number): number[] {
  const sieve = new Array<boolean>(n + 1).fill(true);
  sieve[0] = sieve[1] = false;
  for (let i = 2; i * i <= n; i++) {
    if (sieve[i]) for (let j = i * i; j <= n; j += i) sieve[j] = false;
  }
  return sieve.flatMap((isPrime, i) => (isPrime ? [i] : []));
}

/** li(x) = li(2) + integral_2^x dt/ln t, Simpson-sampled (deterministic). */
function li(x: number): number {
  if (x <= 2) return 1.045;
  const steps = 60;
  const h = (x - 2) / steps;
  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const t = 2 + i * h;
    const w = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
    sum += (w / Math.log(t)) * (h / 3);
  }
  return 1.045 + sum;
}

const phase = (t: number, start: number, end: number): number =>
  easeInOut(clamp01((t - start) / (end - start)));

export const paperRiemann = defineTemplate({
  id: "paper-riemann",
  title: "Riemann hypothesis (claimed proof)",
  description:
    "Liu 2026, arXiv:2611.38136 — claimed complete proof following Alpoge's Lean proof; " +
    "machine-checked, NOT peer-reviewed. Zeta zeros on Re(s)=1/2, pi(x) vs li(x), error waves.",
  params: PARAMS,
  duration: DURATION,
  loop: true,
  texLabels: (p) => [
    "\\zeta\\!\\left(\\tfrac12 + i\\gamma\\right) = 0,\\quad \\gamma \\approx 14.13,\\ 21.02,\\ 25.01,\\ \\dots",
    `\\pi(x) \\approx \\mathrm{li}(x),\\quad \\pi(${fmt(num(p, "xMax"), 0)}) = ${primesUpTo(Math.round(num(p, "xMax"))).length},\\ \\mathrm{li}(${fmt(num(p, "xMax"), 0)}) \\approx ${fmt(li(num(p, "xMax")), 1)}`,
    "\\text{claimed proof (Liu 2026) — machine-checked, not peer-reviewed}",
  ],
  build: (p, t) => {
    const zerosShown = Math.round(num(p, "zeros"));
    const xMax = num(p, "xMax");
    const strip = num(p, "strip");
    const nodes: SceneNode[] = [];

    nodes.push(
      texLabel(
        "title",
        -7.7,
        4.05,
        "\\text{Riemann: every zero on } \\mathrm{Re}(s)=\\tfrac12\\text{?}",
        COLORS.fg,
        21,
      ),
      /* Panel backdrops */
      {
        id: "panel-left",
        kind: "rect",
        layer: "static",
        at: [-5.4, -0.1],
        width: 4.3,
        height: 6.9,
        style: { fill: "rgba(88,196,221,0.05)", stroke: COLORS.muted, width: 1 },
      },
      {
        id: "panel-right",
        kind: "rect",
        layer: "static",
        at: [2.7, 1.55],
        width: 9.9,
        height: 3.5,
        style: { fill: "rgba(131,193,103,0.04)", stroke: COLORS.muted, width: 1 },
      },
      {
        id: "panel-error",
        kind: "rect",
        layer: "static",
        at: [2.7, -2.15],
        width: 9.9,
        height: 2.5,
        style: { fill: "rgba(199,146,234,0.05)", stroke: COLORS.muted, width: 1 },
      },
      /* Critical strip 0 < Re(s) < 1, then the critical line itself. */
      {
        id: "critical-strip",
        kind: "rect",
        at: [(reX(0) + reX(1)) / 2, imY(25)],
        width: reX(1) - reX(0),
        height: imY(50) - imY(0),
        style: { fill: COLORS.blue, opacity: 0.28 * strip, stroke: COLORS.blue, width: 1 },
      },
      {
        id: "critical-line",
        kind: "line",
        from: [reX(0.5), imY(0)],
        to: [reX(0.5), imY(50)],
        style: { stroke: COLORS.yellow, width: 2.5, dash: [7, 5] },
      },
      {
        id: "re-axis",
        kind: "line",
        layer: "static",
        from: [reX(-0.5), imY(0)],
        to: [reX(1.5), imY(0)],
        style: { stroke: COLORS.muted, width: 1 },
      },
      texLabel("strip-label", reX(0) - 0.55, imY(47), "0<\\mathrm{Re}(s)<1", COLORS.blue, 15),
      texLabel(
        "line-label",
        reX(0.5) + 0.18,
        imY(2),
        "\\mathrm{Re}(s)=\\tfrac12",
        COLORS.yellow,
        15,
      ),
      texLabel("im-label", reX(-0.5) - 0.1, imY(50) + 0.18, "\\mathrm{Im}(s)", COLORS.muted, 15),
    );

    /* Zeros light up one by one on the line; a halo pulses as each lands. */
    const light = phase(t, 0.4, 4.2);
    GAMMAS.slice(0, zerosShown).forEach((gamma, i) => {
      const at: readonly [number, number] = [reX(0.5), imY(gamma)];
      const lit = light * zerosShown > i;
      const justLit = lit ? clamp01(light * zerosShown - i) : 0;
      if (lit && justLit < 1) {
        nodes.push({
          id: `zero-halo-${i}`,
          kind: "circle",
          center: at,
          radius: 0.14 + 0.3 * justLit,
          style: { stroke: COLORS.yellow, width: 2, opacity: 1 - justLit },
        });
      }
      nodes.push({
        id: `zero-${i}`,
        kind: "point",
        at,
        radius: lit ? 6 : 3.5,
        ...(lit ? { label: fmt(gamma) } : {}),
        style: { fill: lit ? COLORS.yellow : COLORS.muted, opacity: lit ? 1 : 0.45 },
      });
    });
    nodes.push(
      texLabel(
        "zero-eq",
        -7.55,
        -3.85,
        "\\zeta\\!\\left(\\tfrac12+i\\gamma\\right)=0",
        COLORS.yellow,
        17,
      ),
    );

    /* Prime staircase pi(x) drawing itself, li(x) smooth underneath. */
    const primes = primesUpTo(Math.round(xMax));
    const vMax = li(xMax) * 1.08;
    const draw = phase(t, 2.2, 8.2);
    const xDraw = 2 + (xMax - 2) * draw;

    const liPoints: (readonly [number, number])[] = [];
    for (let i = 0; i <= 72; i++) {
      const x = 2 + ((xDraw - 2) * i) / 72;
      liPoints.push([px(x, xMax), countY(li(x), vMax)]);
    }
    nodes.push({
      id: "li-curve",
      kind: "plot",
      points: liPoints,
      style: { stroke: COLORS.green, width: 2.5 },
    });

    const stair: (readonly [number, number])[] = [[px(0, xMax), countY(0, vMax)]];
    let count = 0;
    for (const prime of primes) {
      if (prime > xDraw) break;
      stair.push([px(prime, xMax), countY(count, vMax)]);
      count++;
      stair.push([px(prime, xMax), countY(count, vMax)]);
    }
    stair.push([px(xDraw, xMax), countY(count, vMax)]);
    nodes.push(
      {
        id: "pi-staircase",
        kind: "plot",
        points: stair,
        style: { stroke: COLORS.orange, width: 2.5 },
      },
      {
        id: "pi-tip",
        kind: "point",
        at: [px(xDraw, xMax), countY(count, vMax)],
        radius: 5,
        style: { fill: COLORS.orange },
      },
      texLabel(
        "pi-label",
        4.2,
        2.95,
        `\\pi(x)\\ \\text{(steps)},\\quad \\mathrm{li}(x)\\ \\text{(smooth)}`,
        COLORS.orange,
        16,
      ),
      texLabel("pi-count", 4.2, 2.45, `\\pi(${fmt(xDraw, 0)}) = ${count}`, COLORS.muted, 15),
    );

    /* Error pi(x)-li(x): the oscillation the zeros' waves must explain.
       Explicit formula: each zero contributes a wave ~cos(gamma ln x). */
    const errDraw = phase(t, 5.0, 11.0);
    const errX = 2 + (xMax - 2) * errDraw;
    const errScale = 0.85 / Math.max(2, Math.sqrt(xMax) / 4);
    const errPoints: (readonly [number, number])[] = [];
    const wavePoints: (readonly [number, number])[] = [];
    for (let i = 0; i <= 120; i++) {
      const x = 2 + ((errX - 2) * i) / 120;
      const pi = primes.filter((prime) => prime <= x).length;
      errPoints.push([px(x, xMax), -2.15 + (pi - li(x)) * errScale]);
      let wave = 0;
      GAMMAS.slice(0, zerosShown).forEach((gamma) => {
        wave += Math.cos(gamma * Math.log(x)) / Math.sqrt(0.25 + gamma * gamma);
      });
      wavePoints.push([px(x, xMax), -2.15 - wave * 2.4]);
    }
    nodes.push(
      {
        id: "err-zero",
        kind: "line",
        layer: "static",
        from: [px(0, xMax), -2.15],
        to: [px(xMax, xMax), -2.15],
        style: { stroke: COLORS.muted, width: 1, dash: [4, 5] },
      },
      {
        id: "zero-waves",
        kind: "plot",
        points: wavePoints,
        style: { stroke: COLORS.purple, width: 1.5, opacity: 0.65 },
      },
      {
        id: "error-curve",
        kind: "plot",
        points: errPoints,
        style: { stroke: COLORS.pink, width: 2.5 },
      },
      texLabel(
        "err-label",
        -1.9,
        -1.25,
        "\\pi(x)-\\mathrm{li}(x):\\ \\text{zeros as correcting waves}",
        COLORS.pink,
        16,
      ),
      {
        id: "caption",
        kind: "text",
        at: [0, -4.22],
        align: "center",
        text: "Liu 2026 (arXiv:2611.38136): CLAIMED complete proof, following Alpoge's Lean proof — machine-checked, NOT peer-reviewed.",
        style: { fill: COLORS.red, fontSize: 14 },
      },
    );

    return baseScene(
      "paper-riemann",
      "Riemann hypothesis (claimed proof)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      nodes,
    );
  },
});
