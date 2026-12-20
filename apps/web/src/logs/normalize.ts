import {
  LOG_FIELD_MAX_CHARS,
  LOG_LIST_ITEM_MAX_CHARS,
  LOG_LIST_MAX_ITEMS,
  LOG_MESSAGE_MAX_CHARS,
} from "./config";
import { redactSecrets } from "./redact";
import { LOG_KINDS, type LogEntry, type LogEntryInput, type LogKind, type LogUsage } from "./types";
import { isRecord, numberField, oneOf, stringField, type JsonRecord } from "../storage/guards";

/**
 * The single sanitizing boundary for log entries. Every entry — appended,
 * reloaded from storage, or imported from a hostile file — is rebuilt
 * field-by-field here: unknown/forbidden keys (apiKey, __proto__, …) are
 * dropped by construction, strings are redacted and capped, numbers must
 * be finite. Nothing outside this module trusts a raw entry shape.
 */

function capped(text: string, maxChars: number): string {
  const redacted = redactSecrets(text);
  return redacted.length > maxChars ? redacted.slice(0, maxChars) : redacted;
}

function cappedOrNull(text: string | null, maxChars: number): string | null {
  return text === null || text === "" ? null : capped(text, maxChars);
}

function cappedList(items: readonly string[]): readonly string[] {
  return items.slice(0, LOG_LIST_MAX_ITEMS).map((item) => capped(item, LOG_LIST_ITEM_MAX_CHARS));
}

function finiteOrNull(value: number | null | undefined): number | null {
  return value === null || value === undefined || !Number.isFinite(value) ? null : value;
}

function sanitizeUsage(usage: LogUsage | null | undefined): LogUsage | null {
  if (usage === null || usage === undefined) return null;
  return {
    inputTokens: finiteOrNull(usage.inputTokens),
    outputTokens: finiteOrNull(usage.outputTokens),
    reasoningTokens: finiteOrNull(usage.reasoningTokens),
  };
}

let fallbackIdCounter = 0;

/** Unique entry id; randomUUID where available, counter+time otherwise. */
function newLogEntryId(): string {
  const cryptoObject = globalThis.crypto;
  if (cryptoObject !== undefined && typeof cryptoObject.randomUUID === "function") {
    return cryptoObject.randomUUID();
  }
  fallbackIdCounter += 1;
  return `log-${Date.now().toString(36)}-${fallbackIdCounter.toString(36)}`;
}

/** Build a stored entry from typed input: fills id/ts, redacts, caps. */
export function buildLogEntry(input: LogEntryInput): LogEntry {
  return {
    id: cappedOrNull(input.id ?? null, LOG_FIELD_MAX_CHARS) ?? newLogEntryId(),
    ts: cappedOrNull(input.ts ?? null, LOG_FIELD_MAX_CHARS) ?? new Date().toISOString(),
    kind: input.kind,
    conversationId: cappedOrNull(input.conversationId ?? null, LOG_FIELD_MAX_CHARS),
    provider: cappedOrNull(input.provider ?? null, LOG_FIELD_MAX_CHARS),
    model: cappedOrNull(input.model ?? null, LOG_FIELD_MAX_CHARS),
    outcome: cappedOrNull(input.outcome ?? null, LOG_FIELD_MAX_CHARS),
    attempts: finiteOrNull(input.attempts),
    structuredMode: cappedOrNull(input.structuredMode ?? null, LOG_FIELD_MAX_CHARS),
    degradation: cappedOrNull(input.degradation ?? null, LOG_FIELD_MAX_CHARS),
    validationErrors: cappedList(input.validationErrors ?? []),
    autoFixes: cappedList(input.autoFixes ?? []),
    usage: sanitizeUsage(input.usage),
    costUsd: finiteOrNull(input.costUsd),
    durationMs: finiteOrNull(input.durationMs),
    message: capped(input.message ?? "", LOG_MESSAGE_MAX_CHARS),
  };
}

function stringListField(record: JsonRecord, key: string): readonly string[] {
  const value = record[key];
  if (!Array.isArray(value)) return [];
  return cappedList(value.filter((item): item is string => typeof item === "string"));
}

function usageField(record: JsonRecord): LogUsage | null {
  const value = record["usage"];
  if (!isRecord(value)) return null;
  return sanitizeUsage({
    inputTokens: numberField(value, "inputTokens"),
    outputTokens: numberField(value, "outputTokens"),
    reasoningTokens: numberField(value, "reasoningTokens"),
  });
}

/**
 * Validate + sanitize one untrusted entry (import / storage reload).
 * Returns null when the value is not an entry at all (not a record, or
 * kind missing/unknown); otherwise a rebuilt, redacted, capped entry.
 */
export function parseLogEntry(value: unknown): LogEntry | null {
  if (!isRecord(value)) return null;
  const kind: LogKind | null = oneOf(stringField(value, "kind"), LOG_KINDS);
  if (kind === null) return null;
  return buildLogEntry({
    kind,
    id: stringField(value, "id"),
    ts: stringField(value, "ts"),
    conversationId: stringField(value, "conversationId"),
    provider: stringField(value, "provider"),
    model: stringField(value, "model"),
    outcome: stringField(value, "outcome"),
    attempts: numberField(value, "attempts"),
    structuredMode: stringField(value, "structuredMode"),
    degradation: stringField(value, "degradation"),
    validationErrors: stringListField(value, "validationErrors"),
    autoFixes: stringListField(value, "autoFixes"),
    usage: usageField(value),
    costUsd: numberField(value, "costUsd"),
    durationMs: numberField(value, "durationMs"),
    message: stringField(value, "message") ?? "",
  });
}
