import { ANCHOR_REVOKE_DELAY_MS } from "./config.js";
import type { TauriInternals } from "./detect.js";
import type { SaveFileEnvironment, ShareAttempt } from "./saveFile.js";

/**
 * Real browser seams for the save port: anchor download (web only —
 * Android WebView ignores it, which is why Tauri never reaches this),
 * Web Share with files, and the Clipboard API. Each guards for the
 * missing API and reports instead of throwing.
 */

function anchorDownload(blob: Blob, filename: string): boolean {
  if (typeof document === "undefined") return false;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), ANCHOR_REVOKE_DELAY_MS);
  return true;
}

function canShareFiles(file: File): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

async function shareFiles(file: File): Promise<ShareAttempt> {
  try {
    await navigator.share({ files: [file], title: file.name });
    return "shared";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "cancelled" : "unsupported";
  }
}

/** Clipboard write; false when unavailable or denied. */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || navigator.clipboard === undefined) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function browserSaveFileEnvironment(tauri: TauriInternals | null): SaveFileEnvironment {
  return { tauri, anchorDownload, canShareFiles, shareFiles, copyText: copyTextToClipboard };
}
