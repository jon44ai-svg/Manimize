import { LOG_EXPORT_FILENAME } from "./config";
import { logStore } from "./store";
import { exportLogsJsonText } from "./transfer";
import type { LogEntryInput } from "./types";

/**
 * Browser seams for handing the export to the user: download, Web Share
 * (file), and clipboard. All guard for missing platform APIs and report
 * an outcome instead of throwing, so error cards can offer one tap.
 */

export type LogExportOutcome = "shared" | "downloaded" | "copied" | "cancelled" | "unsupported";

/** Export JSON for the app-wide store (includes last-turn header). */
export function exportLogsJson(): string {
  return exportLogsJsonText(logStore.entries());
}

function logsFile(json: string): File {
  return new File([json], LOG_EXPORT_FILENAME, { type: "application/json" });
}

/** True when navigator.share can take the log export as a file. */
export function canShareLogs(json: string = exportLogsJson()): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [logsFile(json)] });
}

export function downloadLogs(json: string = exportLogsJson()): LogExportOutcome {
  if (typeof document === "undefined") return "unsupported";
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = LOG_EXPORT_FILENAME;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return "downloaded";
}

export async function shareLogs(json: string = exportLogsJson()): Promise<LogExportOutcome> {
  if (!canShareLogs(json)) return "unsupported";
  try {
    await navigator.share({ files: [logsFile(json)], title: LOG_EXPORT_FILENAME });
    return "shared";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "cancelled" : "unsupported";
  }
}

export async function copyLogs(json: string = exportLogsJson()): Promise<LogExportOutcome> {
  if (typeof navigator === "undefined" || navigator.clipboard === undefined) {
    return "unsupported";
  }
  try {
    await navigator.clipboard.writeText(json);
    return "copied";
  } catch {
    return "unsupported";
  }
}

/**
 * One-tap export for error cards: optionally record the just-failed turn
 * first (so it is guaranteed present even before pipeline wiring lands),
 * then share when the platform supports file sharing, else download.
 */
export async function exportLogsOneTap(
  pendingEntry: LogEntryInput | null,
): Promise<LogExportOutcome> {
  if (pendingEntry !== null) logStore.append(pendingEntry);
  const json = exportLogsJson();
  if (canShareLogs(json)) {
    const outcome = await shareLogs(json);
    if (outcome !== "unsupported") return outcome;
  }
  return downloadLogs(json);
}
