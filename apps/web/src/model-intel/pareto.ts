import type { ModelEvalSummary } from "./evalScoring";
import type { EvalCategory } from "./evalTypes";

/**
 * Tradeoff analysis: Pareto frontier over (success ↑, cost ↓, time ↓)
 * plus a recommendation with reasoning. Seed recommendations (before any
 * eval data exists) come only from pricing/capability signals and Jo's
 * observed failures, and are labeled UNVERIFIED — never presented as
 * measured results.
 */

function dominates(a: ModelEvalSummary, b: ModelEvalSummary): boolean {
  const costA = a.meanCostUsd ?? Number.POSITIVE_INFINITY;
  const costB = b.meanCostUsd ?? Number.POSITIVE_INFINITY;
  const noWorse = a.successRate >= b.successRate && costA <= costB && a.meanWallMs <= b.meanWallMs;
  const strictlyBetter =
    a.successRate > b.successRate || costA < costB || a.meanWallMs < b.meanWallMs;
  return noWorse && strictlyBetter;
}

/** Non-dominated summaries, best success first. */
export function paretoFrontier(
  summaries: readonly ModelEvalSummary[],
): readonly ModelEvalSummary[] {
  return summaries
    .filter(
      (candidate) => !summaries.some((other) => other !== candidate && dominates(other, candidate)),
    )
    .sort((a, b) => b.successRate - a.successRate || a.meanWallMs - b.meanWallMs);
}

export interface Recommendation {
  readonly providerId: string;
  readonly model: string;
  readonly category: EvalCategory | "all";
  readonly reasoning: string;
  /** True until backed by eval records for this category. */
  readonly unverified: boolean;
  readonly onParetoFrontier: boolean;
}

/**
 * Recommend from eval summaries: highest success, then lowest cost,
 * then fastest. Null when there is no data (caller shows seeds).
 */
export function recommendFromEval(summaries: readonly ModelEvalSummary[]): Recommendation | null {
  if (summaries.length === 0) return null;
  const frontier = paretoFrontier(summaries);
  const ranked = [...summaries].sort(
    (a, b) =>
      b.successRate - a.successRate ||
      (a.meanCostUsd ?? Number.POSITIVE_INFINITY) - (b.meanCostUsd ?? Number.POSITIVE_INFINITY) ||
      a.meanWallMs - b.meanWallMs,
  );
  const best = ranked[0];
  if (best === undefined) return null;
  const cost =
    best.meanCostUsd === null ? "cost unreported" : `$${best.meanCostUsd.toFixed(4)}/task`;
  return {
    providerId: best.providerId,
    model: best.model,
    category: best.category,
    reasoning:
      `${Math.round(best.successRate * 100)}% success over ${best.tasks} tasks ` +
      `(${Math.round(best.firstTryRate * 100)}% first-try, ${best.meanRepairs.toFixed(2)} repairs/task), ` +
      `${cost}, ${(best.meanWallMs / 1_000).toFixed(1)}s mean wall. ` +
      (frontier.includes(best)
        ? "On the Pareto frontier (no model beats it on success, cost and time together)."
        : "Not on the Pareto frontier — check frontier models for a cheaper/faster tradeoff."),
    unverified: false,
    onParetoFrontier: frontier.includes(best),
  };
}

/**
 * Seed guidance before eval data. Grounded in: structured-output support
 * matters most for scene IR; repair loops dominate cost (observed
 * DeepSeek-v4.1-flash: 4 attempts, ~100s, 28–34k input tokens, still
 * invalid); meta/muse streams ended finish=length with empty output.
 * Model names are patterns to match against the fetched catalog, not
 * claims about specific current ids.
 */
export interface SeedGuidance {
  readonly category: EvalCategory | "all";
  readonly guidance: string;
  readonly avoidPatterns: readonly string[];
  readonly preferPatterns: readonly string[];
}

const SEED_GUIDANCE: readonly SeedGuidance[] = [
  {
    category: "all",
    guidance:
      "UNVERIFIED seed: prefer a model whose catalog entry lists structured-output support " +
      "(response_format) and mid-tier pricing; a cheap model that needs 3 repairs costs more " +
      "than a pricier first-try model because every repair re-sends ~8k input tokens. " +
      "Run the 100-task eval (scripts/eval100.ts) with your key to replace this with data.",
    avoidPatterns: ["deepseek-v4.1-flash", "meta/muse"],
    preferPatterns: [],
  },
  {
    category: "patch-edits",
    guidance:
      "UNVERIFIED seed: patches are small-output, context-heavy; input price and first-try " +
      "validity dominate. A fast mid-tier model usually beats a flagship here.",
    avoidPatterns: ["deepseek-v4.1-flash"],
    preferPatterns: [],
  },
  {
    category: "explain",
    guidance:
      "UNVERIFIED seed: explain needs no structured output, so the cheapest competent model " +
      "wins; structured support is irrelevant for this category.",
    avoidPatterns: [],
    preferPatterns: [],
  },
  {
    category: "python-shim",
    guidance:
      "UNVERIFIED seed: python-shim tasks need code quality plus scene validity; observed " +
      "repair failures were concentrated in code/JSON validity, so weight first-try rate " +
      "over headline price.",
    avoidPatterns: ["deepseek-v4.1-flash", "meta/muse"],
    preferPatterns: [],
  },
];

export function seedGuidanceFor(category: EvalCategory | "all"): SeedGuidance {
  return (
    SEED_GUIDANCE.find((seed) => seed.category === category) ??
    SEED_GUIDANCE[0] ?? { category, guidance: "", avoidPatterns: [], preferPatterns: [] }
  );
}

/** Observed-failure warning for a model id, or null. Labeled unverified. */
export function observedFailureWarning(model: string): string | null {
  const lower = model.toLowerCase();
  if (lower.includes("deepseek-v4.1-flash")) {
    return "Observed 2026-12-20: repair loop failed 4 attempts (~100s, 28–34k input tokens) on unknown track targets / invalid JSON. UNVERIFIED beyond that turn.";
  }
  if (lower.includes("meta/muse")) {
    return "Observed 2026-12-20: stream ended finish=length with empty output. UNVERIFIED beyond that turn.";
  }
  return null;
}
