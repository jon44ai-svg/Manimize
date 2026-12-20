import { BASE64_CHUNK_BYTES, MAX_FILENAME_CHARS, MAX_SAVE_FILE_BYTES } from "./config.js";
import type { TauriInternals } from "./detect.js";

/**
 * Platform save port: the one way exports reach the user. Android
 * WebView silently ignores blob-anchor downloads, so in Tauri the
 * bytes go to the Rust `save_export_file` command (Downloads dir);
 * on web an anchor download is used, with Web Share for shareFile.
 * Every path returns a result — callers toast it, never silent-fail.
 */

export interface SaveFileRequest {
  readonly filename: string;
  readonly mimeType: string;
  readonly data: Blob | Uint8Array | string;
}

export type SaveFileResult =
  | { readonly kind: "saved"; readonly detail: string }
  | { readonly kind: "shared"; readonly detail: string }
  | { readonly kind: "copied"; readonly detail: string }
  | { readonly kind: "cancelled"; readonly detail: string }
  | { readonly kind: "failed"; readonly detail: string };

export type ShareAttempt = "shared" | "cancelled" | "unsupported";

/** Injected seams so selection logic is unit-testable without a DOM. */
export interface SaveFileEnvironment {
  readonly tauri: TauriInternals | null;
  /** Web anchor download; false when no document exists. */
  anchorDownload(blob: Blob, filename: string): boolean;
  canShareFiles(file: File): boolean;
  shareFiles(file: File): Promise<ShareAttempt>;
  copyText(text: string): Promise<boolean>;
}

export interface SaveFilePort {
  saveFile(request: SaveFileRequest): Promise<SaveFileResult>;
  shareFile(request: SaveFileRequest): Promise<SaveFileResult>;
  canShareFile(filename: string, mimeType: string): boolean;
}

/** Strip path separators, control chars, and leading dots; cap length. */
export function sanitizeFilename(filename: string): string {
  const cleaned = filename
    .replace(/[\\/:*?"<>|]/g, "-")
    // eslint-disable-next-line no-control-regex -- stripping controls is the point
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/^\.+/, "")
    .trim();
  const fallback = cleaned === "" ? "manimize-export" : cleaned;
  if (fallback.length <= MAX_FILENAME_CHARS) return fallback;
  const dot = fallback.lastIndexOf(".");
  const extension = dot > 0 ? fallback.slice(dot) : "";
  return fallback.slice(0, MAX_FILENAME_CHARS - extension.length) + extension;
}

/** Chunked base64 so large exports never build one giant call stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  let encoded = "";
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_BYTES) {
    const chunk = bytes.subarray(offset, offset + BASE64_CHUNK_BYTES);
    let binary = "";
    for (const byte of chunk) binary += String.fromCharCode(byte);
    encoded += btoa(binary);
  }
  return encoded;
}

function requestBlob(request: SaveFileRequest): Blob {
  if (request.data instanceof Blob) return request.data;
  // Copy bytes so the Blob owns an ArrayBuffer-backed view.
  const part = typeof request.data === "string" ? request.data : new Uint8Array(request.data);
  return new Blob([part], { type: request.mimeType });
}

async function requestBytes(request: SaveFileRequest): Promise<Uint8Array> {
  if (typeof request.data === "string") return new TextEncoder().encode(request.data);
  if (request.data instanceof Uint8Array) return request.data;
  return new Uint8Array(await request.data.arrayBuffer());
}

function tooLarge(sizeBytes: number): SaveFileResult {
  const limitMb = Math.round(MAX_SAVE_FILE_BYTES / (1024 * 1024));
  const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(1);
  return { kind: "failed", detail: `File is ${sizeMb} MB; the save limit is ${limitMb} MB.` };
}

export function createSaveFilePort(env: SaveFileEnvironment): SaveFilePort {
  const copyFallback = async (
    request: SaveFileRequest,
    reason: string,
  ): Promise<SaveFileResult> => {
    if (typeof request.data === "string" && (await env.copyText(request.data))) {
      return { kind: "copied", detail: `${reason} Copied to clipboard instead.` };
    }
    return { kind: "failed", detail: reason };
  };

  const saveFile = async (request: SaveFileRequest): Promise<SaveFileResult> => {
    const filename = sanitizeFilename(request.filename);
    const sizeBytes = requestBlob(request).size;
    if (sizeBytes > MAX_SAVE_FILE_BYTES) return tooLarge(sizeBytes);
    if (env.tauri !== null) {
      try {
        const bytes = await requestBytes(request);
        const savedPath: unknown = await env.tauri.invoke("save_export_file", {
          filename,
          mimeType: request.mimeType,
          base64Data: bytesToBase64(bytes),
        });
        if (typeof savedPath !== "string" || savedPath === "") {
          throw new Error("save_export_file returned a malformed result");
        }
        return { kind: "saved", detail: savedPath };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return copyFallback(request, `Save failed: ${reason}`);
      }
    }
    if (env.anchorDownload(requestBlob(request), filename)) {
      return { kind: "saved", detail: filename };
    }
    return copyFallback(request, "Downloads are unavailable here.");
  };

  const shareFile = async (request: SaveFileRequest): Promise<SaveFileResult> => {
    const filename = sanitizeFilename(request.filename);
    const file = new File([requestBlob(request)], filename, { type: request.mimeType });
    if (env.canShareFiles(file)) {
      const attempt = await env.shareFiles(file);
      if (attempt === "shared") return { kind: "shared", detail: filename };
      if (attempt === "cancelled") return { kind: "cancelled", detail: "Share cancelled." };
    }
    // No Web Share (Android WebView, desktop): saving is the honest
    // fallback, and the result says so instead of pretending to share.
    return saveFile(request);
  };

  return {
    saveFile,
    shareFile,
    canShareFile: (filename, mimeType) =>
      env.canShareFiles(new File([], sanitizeFilename(filename), { type: mimeType })),
  };
}
