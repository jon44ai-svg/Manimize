import type { ExportResult } from "./types";

/**
 * Handing a finished export to the user: plain download anchors (in the
 * panel), the manifest sidecar, and the Web Share API with files when
 * the platform supports it. Only the exported media file is shared —
 * never scene JSON, chat content, or credentials.
 */

export function manifestFilename(result: ExportResult): string {
  return `${result.filename}.manifest.json`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export type ShareFileOutcome = "shared" | "cancelled" | "unsupported";

/** True when navigator.share can take this export as a file. */
export function canShareExportFile(result: ExportResult): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  const file = new File([result.blob], result.filename, { type: result.blob.type });
  return navigator.canShare({ files: [file] });
}

export async function shareExportFile(result: ExportResult): Promise<ShareFileOutcome> {
  if (!canShareExportFile(result)) return "unsupported";
  const file = new File([result.blob], result.filename, { type: result.blob.type });
  try {
    await navigator.share({ files: [file], title: result.filename });
    return "shared";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "cancelled" : "unsupported";
  }
}
