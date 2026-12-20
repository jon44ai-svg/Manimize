import type { LOG_EXPORT_FORMAT, LOG_EXPORT_VERSION } from "./config";

/**
 * Structured local log entries. Absence is explicit (null / empty list),
 * matching the storage contract. API keys are absent by construction:
 * every string is redacted before it is stored or exported (redact.ts).
 */

export const LOG_KINDS = ["turn", "attempt", "error", "decision", "system"] as const;
export type LogKind = (typeof LOG_KINDS)[number];

export interface LogUsage {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly reasoningTokens: number | null;
}

export interface LogEntry {
  readonly id: string;
  /** ISO-8601 timestamp. */
  readonly ts: string;
  readonly kind: LogKind;
  readonly conversationId: string | null;
  readonly provider: string | null;
  readonly model: string | null;
  /** Turn outcome ("scene", "failed", …) for turn/error entries. */
  readonly outcome: string | null;
  /** LLM calls made (initial + repairs) when known. */
  readonly attempts: number | null;
  /** Structured-output mode actually used (strict schema, prompt-only, …). */
  readonly structuredMode: string | null;
  /** Degradation step taken, if any (e.g. "strict-schema -> prompt-only"). */
  readonly degradation: string | null;
  readonly validationErrors: readonly string[];
  readonly autoFixes: readonly string[];
  readonly usage: LogUsage | null;
  readonly costUsd: number | null;
  readonly durationMs: number | null;
  /** Human-readable summary, always secret-redacted and length-capped. */
  readonly message: string;
}

/**
 * Append input: only `kind` is required; omitted fields become explicit
 * nulls / empty lists. `id`/`ts` may be supplied (imports, tests) and are
 * generated otherwise.
 */
export interface LogEntryInput {
  readonly kind: LogKind;
  readonly message?: string;
  readonly id?: string | null;
  readonly ts?: string | null;
  readonly conversationId?: string | null;
  readonly provider?: string | null;
  readonly model?: string | null;
  readonly outcome?: string | null;
  readonly attempts?: number | null;
  readonly structuredMode?: string | null;
  readonly degradation?: string | null;
  readonly validationErrors?: readonly string[];
  readonly autoFixes?: readonly string[];
  readonly usage?: LogUsage | null;
  readonly costUsd?: number | null;
  readonly durationMs?: number | null;
}

/** Header summary of the most recent turn/error entry in an export. */
export interface LastTurnSummary {
  readonly ts: string;
  readonly kind: LogKind;
  readonly outcome: string | null;
  readonly provider: string | null;
  readonly model: string | null;
  readonly attempts: number | null;
  readonly durationMs: number | null;
  readonly costUsd: number | null;
  readonly message: string;
}

/** Versioned export envelope; the only shape import accepts. */
export interface LogExportEnvelope {
  readonly format: typeof LOG_EXPORT_FORMAT;
  readonly version: typeof LOG_EXPORT_VERSION;
  readonly exportedAt: string;
  readonly lastTurn: LastTurnSummary | null;
  readonly entries: readonly LogEntry[];
}

export type ImportLogsResult =
  | {
      readonly ok: true;
      readonly exportedAt: string | null;
      readonly lastTurn: LastTurnSummary | null;
      readonly entries: readonly LogEntry[];
      /** Entries dropped as invalid, plus entries cut by the count cap. */
      readonly droppedCount: number;
    }
  | { readonly ok: false; readonly error: string };
