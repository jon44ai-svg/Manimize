import {
  canShareFile,
  copyText,
  datedExportFilename,
  saveFile,
  shareFile,
} from "../platform/index";
import type { SaveFileRequest, SaveFileResult } from "../platform/index";
import { LOG_EXPORT_FILENAME_STEM } from "./config";
import { logStore } from "./store";
import { exportLogsJsonText } from "./transfer";
import type { LogEntryInput } from "./types";

/**
 * Handing the log export to the user, via the platform save port:
 * Rust `save_export_file` in Tauri (Android WebView ignores the old
 * blob-anchor download — tapping Export logs did nothing), anchor
 * download / Web Share on web, clipboard fallback for this text
 * payload when saving fails. Outcomes are results, never silent.
 */

export type LogExportOutcome = SaveFileResult;

/** Export JSON for the app-wide store (includes last-turn header). */
export function exportLogsJson(): string {
  return exportLogsJsonText(logStore.entries());
}

/** Dated at click time so repeat exports never collide in Downloads. */
export function logsExportFilename(date: Date = new Date()): string {
  return datedExportFilename(LOG_EXPORT_FILENAME_STEM, "json", date);
}

function logsRequest(json: string): SaveFileRequest {
  return { filename: logsExportFilename(), mimeType: "application/json", data: json };
}

/** True when Web Share can take the log export as a file. */
export function canShareLogs(): boolean {
  return canShareFile(logsExportFilename(), "application/json");
}

export function downloadLogs(json: string = exportLogsJson()): Promise<LogExportOutcome> {
  return saveFile(logsRequest(json));
}

/** Share sheet when supported; otherwise saves (result says which). */
export function shareLogs(json: string = exportLogsJson()): Promise<LogExportOutcome> {
  return shareFile(logsRequest(json));
}

export async function copyLogs(json: string = exportLogsJson()): Promise<LogExportOutcome> {
  return (await copyText(json))
    ? { kind: "copied", detail: "Logs copied to clipboard." }
    : { kind: "failed", detail: "Clipboard is unavailable here." };
}

/**
 * One-tap export for error cards: optionally record the just-failed
 * turn first (so it is guaranteed present), then share when the
 * platform supports file sharing, else save via the port.
 */
export async function exportLogsOneTap(
  pendingEntry: LogEntryInput | null,
): Promise<LogExportOutcome> {
  if (pendingEntry !== null) logStore.append(pendingEntry);
  const json = exportLogsJson();
  return canShareLogs() ? shareLogs(json) : downloadLogs(json);
}
