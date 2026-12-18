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
