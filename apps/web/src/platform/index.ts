/**
 * Platform port: the only place desktop (Tauri) APIs enter the
 * frontend, so the same code runs on web, desktop, and a future
 * Android build. Exactly three exports:
 *
 * - `isTauri()` — runtime detection via `window.__TAURI_INTERNALS__`.
 * - `platformFetch` — `FetchFn` for provider calls: Rust
 *   `http_request` in Tauri (buffered, no streaming: SSE text arrives
 *   whole at the end), global fetch on web.
 * - `keychainStore` — OS keychain in Tauri (`available: true`); on web
 *   a flagged no-op (`available: false`, get → null). BYOK keys stored
 *   here are per-device and never synced or exported.
 *
 * Detection runs per call, not once at module load, so a late-injected
 * bridge (or a test swapping globals) is honoured.
 */
import type { FetchFn } from "@manimize/llm";
import { browserRoot, detectTauri } from "./detect.js";
import { createPlatformFetch } from "./platform-fetch.js";
import { createKeychainStore } from "./tauri-bridge.js";
import type { KeychainStore } from "./tauri-bridge.js";

export function isTauri(): boolean {
  return detectTauri(browserRoot()) !== null;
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
