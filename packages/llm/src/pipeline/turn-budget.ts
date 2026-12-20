import { TURN_BUDGET } from "../config.js";
import type { TokenUsage } from "../types.js";
import type { ValidationIssue } from "./envelope.js";

/**
 * Whole-turn budget: wall time, total tokens and provider-reported
 * cost across initial call + repairs, plus non-convergence detection.
 * Checked before each repair; a stop carries reason + suggested actions.
 */
export const BUDGET_STOP_REASONS = {
  wallTime: "wall-time",
  tokens: "tokens",
  cost: "cost",
  nonConverging: "non-converging",
} as const;
export type BudgetStopReason = (typeof BUDGET_STOP_REASONS)[keyof typeof BUDGET_STOP_REASONS];

export interface BudgetStop {
  readonly reason: BudgetStopReason;
  readonly message: string;
  readonly elapsedMs: number;
  /** Input+output tokens reported so far; null when unreported. */
  readonly totalTokens: number | null;
  readonly costUsd: number | null;
  readonly suggestedActions: readonly string[];
}

export interface TurnBudgetCaps {
  readonly maxWallMs: number;
  readonly maxTotalTokens: number;
  readonly maxCostUsd: number;
}

export const DEFAULT_TURN_BUDGET: TurnBudgetCaps = TURN_BUDGET;

const SUGGESTED_ACTIONS: Readonly<Record<BudgetStopReason, readonly string[]>> = {
  "wall-time": [
    "Try a faster or stronger model",
    "Simplify the request (fewer nodes/tracks)",
    "Retry — the model may have had a slow run",
  ],
  tokens: [
    "Try a stronger model that needs fewer repairs",
    "Simplify the request (fewer nodes/tracks)",
    "Start a new conversation to drop history",
  ],
  cost: [
    "Try a cheaper or stronger model that needs fewer repairs",
    "Simplify the request (fewer nodes/tracks)",
  ],
  "non-converging": [
    "Try a stronger model — this one keeps making the same mistake",
    "Simplify or rephrase the request",
  ],
};

/** Error-class signature: issue codes + index-free paths, order-free. */
export function issueSignature(issues: readonly ValidationIssue[]): string {
  const parts = issues.map((entry) => `${entry.code}:${entry.path.replace(/\[\d+\]/g, "[]")}`);
  return [...new Set(parts)].sort().join("|");
}

function totalTokensOf(usage: TokenUsage): number | null {
  if (usage.inputTokens === null && usage.outputTokens === null) return null;
  return (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0);
}

export class TurnBudget {
  readonly #caps: TurnBudgetCaps;
  readonly #now: () => number;
  readonly #startedAt: number;
  #lastSignature: string | null = null;

  constructor(caps: TurnBudgetCaps, now: () => number = Date.now) {
    this.#caps = caps;
    this.#now = now;
    this.#startedAt = now();
  }

  elapsedMs(): number {
    return Math.max(0, this.#now() - this.#startedAt);
  }

  /** Wall time left for the next request, floored at 0. */
  remainingMs(): number {
    return Math.max(0, this.#caps.maxWallMs - this.elapsedMs());
  }

  #stop(reason: BudgetStopReason, message: string, usage: TokenUsage): BudgetStop {
    return {
      reason,
      message,
      elapsedMs: this.elapsedMs(),
      totalTokens: totalTokensOf(usage),
      costUsd: usage.costUsd,
      suggestedActions: SUGGESTED_ACTIONS[reason],
    };
  }

  /** Budget stop if another repair call would exceed a cap, else null. */
  checkBeforeRepair(usage: TokenUsage): BudgetStop | null {
    const elapsed = this.elapsedMs();
    if (elapsed >= this.#caps.maxWallMs) {
      return this.#stop(
        BUDGET_STOP_REASONS.wallTime,
        `turn budget reached: ${(elapsed / 1000).toFixed(0)}s of ${this.#caps.maxWallMs / 1000}s spent`,
        usage,
      );
    }
    const tokens = totalTokensOf(usage);
    if (tokens !== null && tokens >= this.#caps.maxTotalTokens) {
      return this.#stop(
        BUDGET_STOP_REASONS.tokens,
        `turn budget reached: ${tokens} tokens of ${this.#caps.maxTotalTokens} spent`,
        usage,
      );
    }
    if (usage.costUsd !== null && usage.costUsd >= this.#caps.maxCostUsd) {
      return this.#stop(
        BUDGET_STOP_REASONS.cost,
        `turn budget reached: $${usage.costUsd.toFixed(3)} of $${this.#caps.maxCostUsd.toFixed(2)} spent`,
        usage,
      );
    }
    return null;
  }

  /**
   * Record one invalid attempt's issues. Returns a non-converging stop
   * when the same error class repeats consecutively — the repair is not
   * converging and another identical call would only spend more.
   */
  recordInvalidAttempt(issues: readonly ValidationIssue[], usage: TokenUsage): BudgetStop | null {
    const signature = issueSignature(issues);
    const repeated = signature !== "" && signature === this.#lastSignature;
    this.#lastSignature = signature;
    if (!repeated) return null;
    const classes = signature.split("|").join(", ");
    return this.#stop(
      BUDGET_STOP_REASONS.nonConverging,
      `stopped repairing: the same validation errors repeated (${classes})`,
      usage,
    );
  }

  /** A valid attempt resets non-convergence tracking. */
  recordValidAttempt(): void {
    this.#lastSignature = null;
  }
}
