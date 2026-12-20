import { canShareFile, isTauri, saveFile, shareFile } from "../platform/index";
import type { SaveFileResult } from "../platform/index";
import type { ExportResult } from "./types";

/**
 * Handing a finished export to the user via the platform save port:
 * Rust `save_export_file` in Tauri (Android WebView ignores blob
 * anchors), anchor download / Web Share on web. Only the exported
 * media file is shared — never scene JSON, chat content, or keys.
 */

export function manifestFilename(result: ExportResult): string {
  return `${result.filename}.manifest.json`;
}

export function saveExportBlob(blob: Blob, filename: string): Promise<SaveFileResult> {
  return saveFile({ filename, mimeType: blob.type, data: blob });
}

/**
 * True when a Share button makes sense: Web Share with files, or
 * Tauri where shareFile falls back to saving to Downloads.
 */
export function canShareExportFile(result: ExportResult): boolean {
  return isTauri() || canShareFile(result.filename, result.blob.type);
}

export function shareExportFile(result: ExportResult): Promise<SaveFileResult> {
  return shareFile({ filename: result.filename, mimeType: result.blob.type, data: result.blob });
}
