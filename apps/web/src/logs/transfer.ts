import {
  LOG_EXPORT_FORMAT,
  LOG_EXPORT_VERSION,
  LOG_IMPORT_MAX_CHARS,
  LOG_IMPORT_MAX_ENTRIES,
} from "./config";
import { parseLogEntry } from "./normalize";
import type { ImportLogsResult, LastTurnSummary, LogEntry, LogExportEnvelope } from "./types";
import { isRecord, parseJson, stringField } from "../storage/guards";

/**
 * Log export/import as a versioned JSON envelope. Import is hostile-input
 * safe: size/count caps, exact format+version check, and every entry is
 * rebuilt through parseLogEntry (unknown/forbidden keys stripped, strings
 * re-redacted). No eval, no prototype pollution by construction.
 */

/** Summary of the newest turn/error entry, for the export header. */
export function lastTurnSummary(entries: readonly LogEntry[]): LastTurnSummary | null {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry === undefined || (entry.kind !== "turn" && entry.kind !== "error")) continue;
    return {
      ts: entry.ts,
      kind: entry.kind,
      outcome: entry.outcome,
      provider: entry.provider,
      model: entry.model,
      attempts: entry.attempts,
      durationMs: entry.durationMs,
      costUsd: entry.costUsd,
      message: entry.message,
    };
  }
  return null;
}

export function buildLogExport(
  entries: readonly LogEntry[],
  exportedAt: string = new Date().toISOString(),
): LogExportEnvelope {
  return {
    format: LOG_EXPORT_FORMAT,
    version: LOG_EXPORT_VERSION,
    exportedAt,
    lastTurn: lastTurnSummary(entries),
    entries,
  };
}

/** Serialize entries to the export JSON text (pretty-printed). */
export function exportLogsJsonText(entries: readonly LogEntry[]): string {
  return JSON.stringify(buildLogExport(entries), null, 2);
}

function parseLastTurn(value: unknown): LastTurnSummary | null {
  // Re-derive from a synthetic entry so imported headers get the same
  // redaction/caps as entries; a malformed header degrades to null.
  if (!isRecord(value)) return null;
  const entry = parseLogEntry({ ...value, id: "imported-header" });
  return entry === null ? null : lastTurnSummary([entry]);
}

/**
 * Parse + validate imported log JSON (file or paste). Oversized text and
 * wrong format/version are rejected; invalid entries are dropped and
 * counted, entries past the count cap are truncated from the oldest end.
 */
export function parseImportedLogs(text: string): ImportLogsResult {
  if (text.length > LOG_IMPORT_MAX_CHARS) {
    return { ok: false, error: `Log file is too large (over ${LOG_IMPORT_MAX_CHARS} characters).` };
  }
  const parsed = parseJson(text);
  if (!isRecord(parsed)) return { ok: false, error: "Not a Manimize log export (invalid JSON)." };
  if (parsed["format"] !== LOG_EXPORT_FORMAT || parsed["version"] !== LOG_EXPORT_VERSION) {
    return { ok: false, error: "Not a Manimize log export (unknown format or version)." };
  }
  const rawEntries = parsed["entries"];
  if (!Array.isArray(rawEntries)) {
    return { ok: false, error: "Log export has no entries list." };
  }
  const cappedRaw = rawEntries.slice(-LOG_IMPORT_MAX_ENTRIES);
  const entries: LogEntry[] = [];
  for (const raw of cappedRaw) {
    const entry = parseLogEntry(raw);
    if (entry !== null) entries.push(entry);
  }
  if (entries.length === 0 && rawEntries.length > 0) {
    return { ok: false, error: "Log export contains no valid entries." };
  }
  return {
    ok: true,
    exportedAt: stringField(parsed, "exportedAt"),
    lastTurn: parseLastTurn(parsed["lastTurn"]) ?? lastTurnSummary(entries),
    entries,
    droppedCount: rawEntries.length - entries.length,
  };
}
