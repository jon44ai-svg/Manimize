import type { AutoFix, BudgetStop, ProviderConfig } from "@manimize/llm";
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
  /** Deterministic pre-repairs applied this turn (llm AutoFix list). */
  readonly autoFixes?: readonly AutoFix[];
  /** Budget/non-convergence stop, when the turn ended on one. */
  readonly budgetStop?: BudgetStop | null;
}

/** Detail lines for auto-fixes, shared by turnStatus and turnRunner. */
function autoFixDetailLines(autoFixes: readonly AutoFix[]): string[] {
  return autoFixes.map((fix) => `Auto-fixed (${fix.path}): ${fix.message}`);
}

/** Detail line for a budget stop, or null when the turn did not stop. */
function budgetStopDetailLine(stop: BudgetStop | null): string | null {
  if (stop === null) return null;
  return `Budget stop (${stop.reason}): ${stop.message}. Suggested: ${stop.suggestedActions.join("; ")}`;
}

export function buildTurnStatus(facts: TurnFacts): TurnStatusView {
  const detail: string[] = [];
  if (facts.trail.length > 0) detail.push(`Steps: ${facts.trail.join(" → ")}`);
  for (const issue of facts.issues) detail.push(`Issue: ${issue}`);
  detail.push(...autoFixDetailLines(facts.autoFixes ?? []));
  const budgetLine = budgetStopDetailLine(facts.budgetStop ?? null);
  if (budgetLine !== null) detail.push(budgetLine);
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
  artifact: "Built artifact",
  "artifact-patch": "Patched artifact",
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

/** Detail lines for a finished outcome: issues, auto-fixes, budget, served-by. */
export function detailIssuesFor(outcome: {
  readonly issues: readonly string[];
  readonly autoFixes: readonly AutoFix[];
  readonly budgetStop: BudgetStop | null;
  readonly servedBy: string | null;
}): string[] {
  const budgetLine = budgetStopDetailLine(outcome.budgetStop);
  const servedLine =
    outcome.servedBy === null ? [] : [`Served by inference provider: ${outcome.servedBy}`];
  return [
    ...outcome.issues,
    ...autoFixDetailLines(outcome.autoFixes),
    ...(budgetLine === null ? [] : [budgetLine]),
    ...servedLine,
  ];
}
