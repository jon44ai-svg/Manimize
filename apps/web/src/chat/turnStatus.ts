import type { ProviderConfig } from "@manimize/llm";
import { TURN_DETAIL_RAW_MAX_CHARS } from "./config";
import type { GenerationKind, TurnOutcome, TurnStatusView } from "./types";

/** Building the collapsed per-turn status card data (see TurnStatusCard). */

export function providerLabel(provider: ProviderConfig): string {
  return `${provider.name} · ${provider.model.length > 0 ? provider.model : "no model"}`;
}

export interface TurnFacts {
  readonly outcome: TurnOutcome;
  readonly attempts: number | null;
  readonly startedAt: number;
  readonly provider: ProviderConfig;
  /** Friendly status labels seen during the turn, in order. */
  readonly trail: readonly string[];
  readonly issues: readonly string[];
  readonly rawText: string | null;
}

export function buildTurnStatus(facts: TurnFacts): TurnStatusView {
  const detail: string[] = [];
  if (facts.trail.length > 0) detail.push(`Steps: ${facts.trail.join(" → ")}`);
  for (const issue of facts.issues) detail.push(`Issue: ${issue}`);
  detail.push(
    `Provider: ${facts.provider.name} (${facts.provider.protocol}, ${facts.provider.baseUrl})`,
  );
  if (facts.rawText !== null && facts.rawText.length > 0) {
    const raw =
      facts.rawText.length > TURN_DETAIL_RAW_MAX_CHARS
        ? `${facts.rawText.slice(0, TURN_DETAIL_RAW_MAX_CHARS)}… [truncated]`
        : facts.rawText;
    detail.push(`Raw model output:\n${raw}`);
  }
  return {
    outcome: facts.outcome,
    attempts: facts.attempts,
    elapsedMs: Math.max(0, Date.now() - facts.startedAt),
    providerLabel: providerLabel(facts.provider),
    detail,
  };
}

export function outcomeForKind(kind: GenerationKind): TurnOutcome {
  if (kind === "error") return "failed";
  return kind;
}

const OUTCOME_LABELS: Readonly<Record<TurnOutcome, string>> = {
  scene: "Built scene",
  patch: "Patched scene",
  explain: "Explained",
  clarify: "Asked a clarifying question",
  python: "Built from Python",
  failed: "Failed",
  cancelled: "Cancelled",
  unknown: "Finished",
};

/** One-line card summary: outcome, attempts/repairs, elapsed, provider. */
export function turnSummary(turn: TurnStatusView): string {
  const parts = [OUTCOME_LABELS[turn.outcome]];
  if (turn.attempts !== null && turn.attempts > 1) {
    parts.push(
      `${turn.attempts} attempts (${turn.attempts - 1} repair${turn.attempts > 2 ? "s" : ""})`,
    );
  } else if (turn.attempts !== null) {
    parts.push("1 attempt");
  }
  if (turn.elapsedMs !== null) parts.push(`${(turn.elapsedMs / 1000).toFixed(1)}s`);
  parts.push(turn.providerLabel);
  return parts.join(" · ");
}
