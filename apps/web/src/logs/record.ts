import { logStore, type LogStore } from "./store";
import type { LogEntry, LogUsage } from "./types";

/**
 * Plain-object recording hooks for the coordinator to call at turn
 * completion / decision points, without coupling the pipeline to the log
 * store's entry shape. Every field is optional; unknown/absent values
 * become explicit nulls. Strings are redacted inside the store.
 */

/** TurnStatusView-like input (chat/types.ts) plus pipeline metadata. */
export interface TurnLogInput {
  /** "scene" | "patch" | "explain" | "clarify" | "python" | "failed" | … */
  readonly outcome?: string | null;
  readonly attempts?: number | null;
  /** TurnStatusView.elapsedMs; `durationMs` wins when both are given. */
  readonly elapsedMs?: number | null;
  readonly durationMs?: number | null;
  /** "Provider name · model" label; split when provider/model are absent. */
  readonly providerLabel?: string | null;
  readonly provider?: string | null;
  readonly model?: string | null;
  readonly conversationId?: string | null;
  readonly structuredMode?: string | null;
  readonly degradation?: string | null;
  readonly validationErrors?: readonly string[];
  readonly autoFixes?: readonly string[];
  readonly usage?: LogUsage | null;
  readonly costUsd?: number | null;
  /** Summary line; falls back to the first detail line, then the outcome. */
  readonly message?: string;
  readonly detail?: readonly string[];
  /** Error message for failed turns; implies kind "error" when present. */
  readonly error?: string | null;
}

export interface DecisionLogInput {
  readonly point?: string | null;
  readonly source?: string | null;
  readonly summary?: string;
  readonly conversationId?: string | null;
  readonly provider?: string | null;
  readonly model?: string | null;
  readonly durationMs?: number | null;
}

const PROVIDER_LABEL_SEPARATOR = " · ";

export function splitProviderLabel(label: string | null | undefined): {
  provider: string | null;
  model: string | null;
} {
  if (label === null || label === undefined || label === "") {
    return { provider: null, model: null };
  }
  const separatorAt = label.indexOf(PROVIDER_LABEL_SEPARATOR);
  if (separatorAt < 0) return { provider: label, model: null };
  return {
    provider: label.slice(0, separatorAt),
    model: label.slice(separatorAt + PROVIDER_LABEL_SEPARATOR.length),
  };
}

function turnMessage(input: TurnLogInput): string {
  if (input.message !== undefined && input.message !== "") return input.message;
  if (input.error !== null && input.error !== undefined && input.error !== "") return input.error;
  const firstDetail = input.detail?.[0];
  if (firstDetail !== undefined && firstDetail !== "") return firstDetail;
  return input.outcome === null || input.outcome === undefined
    ? "Turn finished"
    : `Turn ${input.outcome}`;
}

/** Record one completed/failed turn. Failed outcome or error => kind "error". */
export function recordTurnLog(input: TurnLogInput, store: LogStore = logStore): LogEntry {
  const fromLabel = splitProviderLabel(input.providerLabel);
  const failed =
    input.outcome === "failed" ||
    (input.error !== null && input.error !== undefined && input.error !== "");
  return store.append({
    kind: failed ? "error" : "turn",
    message: turnMessage(input),
    conversationId: input.conversationId ?? null,
    provider: input.provider ?? fromLabel.provider,
    model: input.model ?? fromLabel.model,
    outcome: input.outcome ?? null,
    attempts: input.attempts ?? null,
    structuredMode: input.structuredMode ?? null,
    degradation: input.degradation ?? null,
    validationErrors: input.validationErrors ?? [],
    autoFixes: input.autoFixes ?? [],
    usage: input.usage ?? null,
    costUsd: input.costUsd ?? null,
    durationMs: input.durationMs ?? input.elapsedMs ?? null,
  });
}

/** Record one decision-model / heuristic decision point. */
export function recordDecisionLog(input: DecisionLogInput, store: LogStore = logStore): LogEntry {
  const point = input.point ?? "decision";
  const source = input.source === null || input.source === undefined ? "" : ` (${input.source})`;
  return store.append({
    kind: "decision",
    message: input.summary ?? `${point}${source}`,
    conversationId: input.conversationId ?? null,
    provider: input.provider ?? null,
    model: input.model ?? null,
    durationMs: input.durationMs ?? null,
  });
}
