import { DECISION_THRESHOLDS, type DecisionLogEntry, type GenerationResult } from "@manimize/llm";
import { recordDecisionLog, recordTurnLog } from "../logs/index";
import { recordTurnStats, type TaskType } from "../model-intel/index";
import type { UsageView } from "./types";

/** Persist one finished turn to logs + local model stats (wave2 wiring). */
export function recordTurnOutcome(input: {
  readonly result: GenerationResult;
  readonly providerId: string;
  readonly providerName: string;
  readonly model: string;
  readonly usage: UsageView;
  readonly elapsedMs: number;
  readonly decisionLog: readonly DecisionLogEntry[];
}): void {
  const { result, usage, elapsedMs } = input;
  const taskType: TaskType =
    result.kind === "patch"
      ? "patch"
      : result.kind === "python"
        ? "python"
        : result.kind === "explain" || result.kind === "clarify"
          ? "explain"
          : "scene";
  recordTurnLog({
    outcome: result.kind === "error" ? "failed" : result.kind,
    attempts: result.attempts,
    elapsedMs,
    provider:
      result.servedBy === null || result.servedBy === undefined
        ? input.providerName
        : `${input.providerName} via ${result.servedBy}`,
    model: input.model,
    validationErrors: result.issues.map((issue) => `${issue.path}: ${issue.message}`),
    autoFixes: result.autoFixes.map((fix) => fix.message),
    usage,
    costUsd: usage.costUsd,
    message: result.budgetStop?.message ?? result.text ?? "",
  });
  for (const entry of input.decisionLog) {
    recordDecisionLog({
      point: entry.point,
      source: entry.source,
      summary: entry.summary,
      provider: input.providerName,
      model: input.model,
    });
  }
  recordTurnStats({
    providerId: input.providerId,
    model: input.model,
    taskType,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    costUsd: usage.costUsd,
    wallMs: elapsedMs,
    attempts: result.attempts,
    success: result.kind !== "error",
    at: new Date().toISOString(),
  });
}

export function templateHintFromLog(log: readonly DecisionLogEntry[]): string | null {
  const ranking = log.find((entry) => entry.point === "template-ranking");
  if (ranking === undefined) return null;
  let bestId: string | null = null;
  let bestProbability = 0;
  for (const [id, probability] of Object.entries(ranking.probabilities)) {
    if (probability > bestProbability) {
      bestId = id;
      bestProbability = probability;
    }
  }
  return bestProbability >= DECISION_THRESHOLDS.templateHintMinProbability ? bestId : null;
}
