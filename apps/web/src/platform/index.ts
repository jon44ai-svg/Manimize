/**
 * Platform port: the only place desktop/Android (Tauri) APIs enter
 * the frontend, so the same code runs on web, desktop, and Android.
 *
 * - `isTauri()` / `platformKind()` / `platformLabel()` — runtime
 *   detection via `window.__TAURI_INTERNALS__` + user agent.
 * - `platformFetch` — `FetchFn` for provider calls: Rust
 *   `http_request` in Tauri (buffered, no streaming: SSE text arrives
 *   whole at the end), global fetch on web.
 * - `keychainStore` — OS keychain / Android Keystore in Tauri
 *   (`available: true`); on web a flagged no-op (`available: false`,
 *   get → null). BYOK keys stored here are per-device, never synced.
 * - `saveFile` / `shareFile` / `canShareFile` — exports reach the
 *   user via Rust `save_export_file` in Tauri (Android WebView
 *   ignores blob-anchor downloads), anchor/Web Share on web.
 * - `copyText` — clipboard write reporting success as a boolean.
 * - `showToast` / `toastForSaveResult` / `Toasts` — visible outcome
 *   for every export; mount `<Toasts/>` once at the app root.
 *
 * Detection runs per call, not once at module load, so a late-injected
 * bridge (or a test swapping globals) is honoured.
 */
import type { FetchFn } from "@manimize/llm";
import { browserSaveFileEnvironment, copyTextToClipboard } from "./browserSaveEnv.js";
import {
  browserRoot,
  browserUserAgent,
  detectTauri,
  platformKindOf,
  platformLabelFor,
} from "./detect.js";
import type { PlatformKind } from "./detect.js";
import { createPlatformFetch } from "./platform-fetch.js";
import { createSaveFilePort } from "./saveFile.js";
import type { SaveFilePort, SaveFileRequest, SaveFileResult } from "./saveFile.js";
import { createKeychainStore } from "./tauri-bridge.js";
import type { KeychainStore } from "./tauri-bridge.js";

export type { PlatformKind, SaveFileRequest, SaveFileResult };
export { datedExportFilename } from "./filenames.js";
export { Toasts, showToast, toastForSaveResult } from "./toast.js";
export type { Toast, ToastTone } from "./toast.js";

export function isTauri(): boolean {
  return detectTauri(browserRoot()) !== null;
}

export function platformKind(): PlatformKind {
  return platformKindOf(browserRoot(), browserUserAgent());
}

export function platformLabel(): string {
  return platformLabelFor(platformKind());
}

const webFetch: FetchFn = (input, init) => globalThis.fetch(input, init);

export const platformFetch: FetchFn = (input, init) =>
  createPlatformFetch(detectTauri(browserRoot()), webFetch)(input, init);

export const keychainStore: KeychainStore = {
  get available(): boolean {
    return isTauri();
  },
  get: (service, account) => createKeychainStore(detectTauri(browserRoot())).get(service, account),
  set: (service, account, secret) =>
    createKeychainStore(detectTauri(browserRoot())).set(service, account, secret),
  delete: (service, account) =>
    createKeychainStore(detectTauri(browserRoot())).delete(service, account),
};

function savePort(): SaveFilePort {
  return createSaveFilePort(browserSaveFileEnvironment(detectTauri(browserRoot())));
}

export function saveFile(request: SaveFileRequest): Promise<SaveFileResult> {
  return savePort().saveFile(request);
}

export function shareFile(request: SaveFileRequest): Promise<SaveFileResult> {
  return savePort().shareFile(request);
}

export function canShareFile(filename: string, mimeType: string): boolean {
  return savePort().canShareFile(filename, mimeType);
}

export function copyText(text: string): Promise<boolean> {
  return copyTextToClipboard(text);
}
