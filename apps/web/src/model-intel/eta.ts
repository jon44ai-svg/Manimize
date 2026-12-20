import {
  MS_PER_SECOND,
  PRIOR_COST_P90_FACTOR,
  PRIOR_P90_FACTOR,
  PRIOR_WEIGHT,
  TASK_PRIORS,
  TOKENS_PER_MILLION,
  type TaskType,
} from "./config";
import { quantile } from "./localStats";
import type { PricingPerMillion, TurnStatsRecord } from "./types";

/**
 * ETA + cost per task type: seeded token priors (config.ts) updated by
 * recorded local samples. Means are Bayesian-blended (prior counts as
 * PRIOR_WEIGHT pseudo-samples); p90 comes from samples once there are
 * enough, else a prior spread factor. Always labeled an estimate.
 */

export interface TaskEstimate {
  readonly taskType: TaskType;
  readonly sampleSize: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly attempts: number;
  /** Seconds, p50/p90. */
  readonly etaSecondsP50: number;
  readonly etaSecondsP90: number;
  /** USD p50/p90; null when pricing was not reported. */
  readonly costUsdP50: number | null;
  readonly costUsdP90: number | null;
  /** "prior only" until samples exist; UI shows this verbatim. */
  readonly basis: "prior only" | "prior + local samples";
}

const MIN_SAMPLES_FOR_QUANTILE = 5;

function blend(prior: number, observed: readonly number[]): number {
  if (observed.length === 0) return prior;
  const sum = observed.reduce((total, value) => total + value, 0);
  return (prior * PRIOR_WEIGHT + sum) / (PRIOR_WEIGHT + observed.length);
}

function observed(
  samples: readonly TurnStatsRecord[],
  pick: (s: TurnStatsRecord) => number | null,
) {
  return samples.map(pick).filter((value): value is number => value !== null);
}

export function estimateTask(input: {
  readonly taskType: TaskType;
  readonly pricing: PricingPerMillion;
  readonly samples: readonly TurnStatsRecord[];
}): TaskEstimate {
  const prior = TASK_PRIORS[input.taskType];
  const samples = input.samples;
  const inputTokens = blend(
    prior.inputTokens,
    observed(samples, (s) => s.inputTokens),
  );
  const outputTokens = blend(
    prior.outputTokens,
    observed(samples, (s) => s.outputTokens),
  );
  const attempts = blend(
    prior.attempts,
    samples.map((s) => s.attempts),
  );
  const wallSeconds = samples.map((s) => s.wallMs / MS_PER_SECOND);
  const etaP50 = blend(prior.wallSeconds, wallSeconds);
  const etaP90 =
    wallSeconds.length >= MIN_SAMPLES_FOR_QUANTILE
      ? Math.max(etaP50, quantile(wallSeconds, 0.9) ?? etaP50)
      : etaP50 * PRIOR_P90_FACTOR;
  const { input: inPrice, output: outPrice } = input.pricing;
  const costP50 =
    inPrice === null || outPrice === null
      ? null
      : ((inputTokens * inPrice + outputTokens * outPrice) / TOKENS_PER_MILLION) * attempts;
  const observedCosts = observed(samples, (s) => s.costUsd);
  const costP90 =
    costP50 === null
      ? null
      : observedCosts.length >= MIN_SAMPLES_FOR_QUANTILE
        ? Math.max(costP50, quantile(observedCosts, 0.9) ?? costP50)
        : costP50 * PRIOR_COST_P90_FACTOR;
  return {
    taskType: input.taskType,
    sampleSize: samples.length,
    inputTokens: Math.round(inputTokens),
    outputTokens: Math.round(outputTokens),
    attempts,
    etaSecondsP50: etaP50,
    etaSecondsP90: etaP90,
    costUsdP50: costP50,
    costUsdP90: costP90,
    basis: samples.length === 0 ? "prior only" : "prior + local samples",
  };
}

export function formatUsd(value: number | null): string {
  if (value === null) return "price unavailable";
  if (value === 0) return "$0";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(3)}`;
}

export function formatPricePerMillion(value: number | null): string {
  if (value === null) return "—";
  if (value === 0) return "$0";
  return value < 1 ? `$${value.toFixed(3)}` : `$${value.toFixed(2)}`;
}

export function formatSeconds(value: number): string {
  return value < 90 ? `${Math.round(value)}s` : `${(value / 60).toFixed(1)}m`;
}

export function formatTokens(value: number | null): string {
  if (value === null) return "—";
  return value >= 1_000 ? `${Math.round(value / 1_000)}k` : `${Math.round(value)}`;
}
