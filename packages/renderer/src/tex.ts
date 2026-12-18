import { renderToString } from "katex";
import { LruCache, hashString } from "./cache.js";

/**
 * KaTeX → HTML, cached by content hash (OPTIMIZATION.md §7: TeX is a
 * per-string asset, never re-typeset per frame).
 *
 * Canvas2D cannot draw HTML, so `tex` nodes there use a serif fallback of
 * the raw source; the app shell should overlay these HTML strings
 * (positioned from the node) or the exporter rasterizes them once.
 * KaTeX CSS + fonts are the host app's responsibility.
 */
const cache = new LruCache<string, string>(512);

export function texToHtml(tex: string, displayMode = false): string {
  const key = hashString(`${displayMode ? "d" : "i"}:${tex}`);
  return cache.getOrCompute(key, () =>
    renderToString(tex, {
      displayMode,
      throwOnError: false, // bad LLM TeX renders red, never crashes a frame
      strict: false,
    }),
  );
}

export function texCacheStats(): { size: number; hits: number; misses: number } {
  return { size: cache.size, hits: cache.hits, misses: cache.misses };
}

/** Crude TeX→plain-text for the canvas fallback: strip commands/braces so
 *  "\theta_0 = 30^\circ" reads as "θ₀ = 30°"-ish rather than raw source. */
const GREEK: Readonly<Record<string, string>> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  pi: "π",
  sigma: "σ",
  phi: "φ",
  omega: "ω",
  infty: "∞",
  cdot: "·",
  times: "×",
  approx: "≈",
  leq: "≤",
  geq: "≥",
  neq: "≠",
  rightarrow: "→",
  sqrt: "√",
  int: "∫",
  sum: "Σ",
  circ: "°",
  pm: "±",
  Delta: "Δ",
  Omega: "Ω",
};
const SUB: Readonly<Record<string, string>> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
};
const SUP: Readonly<Record<string, string>> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
};

export function texToPlainText(tex: string): string {
  return tex
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\([a-zA-Z]+)/g, (_, name: string) => GREEK[name] ?? name)
    .replace(/_\{?([0-9])\}?/g, (_, d: string) => SUB[d] ?? d)
    .replace(/\^\{?([0-9-])\}?/g, (_, d: string) => SUP[d] ?? d)
    .replace(/\^°/g, "°")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
