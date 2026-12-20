import { logStore } from "./store";
import type { LogEntry, LogEntryInput } from "./types";

/**
 * Public logs API (wave2 stream C). Coordinator wiring points:
 * - recordTurnLog(plainTurnObject) at turn completion/failure,
 * - recordDecisionLog(plainDecisionObject) at decision points,
 * - appendLog(entry) for attempt/system entries.
 * Everything is redacted + capped in the store; exports never carry keys.
 */

export { LogExportButton, type LogExportButtonProps } from "./LogExportButton";
export { LogEntryList, type LogEntryListProps } from "./LogEntryList";
export { LogsPanel } from "./LogsPanel";
export {
  canShareLogs,
  copyLogs,
  downloadLogs,
  exportLogsJson,
  exportLogsOneTap,
  shareLogs,
  type LogExportOutcome,
} from "./actions";
export {
  recordDecisionLog,
  recordTurnLog,
  splitProviderLabel,
  type DecisionLogInput,
  type TurnLogInput,
} from "./record";
export { containsSecret, redactSecrets } from "./redact";
export { createLogStore, logStore, type LogStore, type LogStoreOptions } from "./store";
export { buildLogExport, exportLogsJsonText, lastTurnSummary, parseImportedLogs } from "./transfer";
export { useLogEntries } from "./useLogEntries";
export {
  LOG_KINDS,
  type ImportLogsResult,
  type LastTurnSummary,
  type LogEntry,
  type LogEntryInput,
  type LogExportEnvelope,
  type LogKind,
  type LogUsage,
} from "./types";

/** Append one entry to the app-wide store; returns the stored entry. */
export function appendLog(entry: LogEntryInput): LogEntry {
  return logStore.append(entry);
}

/** Current app-wide entries, oldest first (stable reference between mutations). */
export function getLogEntries(): readonly LogEntry[] {
  return logStore.entries();
}

/** Drop all locally stored log entries. */
export function clearLogs(): void {
  logStore.clear();
}
