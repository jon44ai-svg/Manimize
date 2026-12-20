import { STORAGE_KEYS } from "@manimize/llm";
import { keyStore } from "../storage/index";
import { isRecord } from "./normalize";

/**
 * Adapter over stream E's key store. Assumed shape:
 *   keyStore.get(id): Promise<string | null> | string | null
 *   keyStore.set(id, key, remember): Promise<void> | void
 *   keyStore.remove(id): Promise<void> | void
 * Method-name fallbacks (getKey/setKey/deleteKey/clear) are probed at
 * runtime so a naming drift degrades to "no saved key", never a crash.
 * Key values pass through here only; they are never rendered or logged.
 */

type KeyStoreMethod = (...args: readonly unknown[]) => unknown;

function methodOf(names: readonly string[]): KeyStoreMethod | null {
  const store: unknown = keyStore;
  if (!isRecord(store)) return null;
  for (const name of names) {
    const candidate = store[name];
    if (typeof candidate === "function") {
      return (...args: readonly unknown[]) => Reflect.apply(candidate, store, [...args]);
    }
  }
  return null;
}

export function decisionKeyId(decisionProviderId: string): string {
  return `decision:${decisionProviderId}`;
}

/**
 * Synchronous first-paint read. The current store is local/session
 * storage, so the key state is known before first render — no false
 * "No key" flash while an async load resolves (2026-12-20). If a future
 * keychain backend is async-only this returns null and readSavedKey
 * refreshes state when it lands.
 */
export function readSavedKeySync(id: string): string | null {
  try {
    const value: unknown = keyStore.getKey(id);
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

/** True when the key lives in persistent (remembered) storage. */
export function hasRememberedKey(id: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    const raw = window.localStorage.getItem(STORAGE_KEYS.rememberedKeys);
    if (raw === null) return false;
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) && typeof parsed[id] === "string" && parsed[id].length > 0;
  } catch {
    return false;
  }
}

export async function readSavedKey(id: string): Promise<string | null> {
  const get = methodOf(["get", "getKey", "read"]);
  if (get === null) return null;
  try {
    const value: unknown = await get(id);
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

export async function writeSavedKey(id: string, key: string, remember: boolean): Promise<void> {
  const set = methodOf(["set", "setKey", "write"]);
  if (set === null) return;
  try {
    await set(id, key, remember);
  } catch {
    // Storage failure must not break chatting; the draft key still works
    // for this session.
  }
}

export async function removeSavedKey(id: string): Promise<void> {
  const remove = methodOf(["remove", "deleteKey", "delete", "clear"]);
  if (remove === null) return;
  try {
    await remove(id);
  } catch {
    // See writeSavedKey.
  }
}
