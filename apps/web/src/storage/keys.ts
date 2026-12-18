import { STORAGE_KEYS } from "@manimize/llm";
import { defaultLocalBackend, defaultSessionBackend } from "./backends.js";
import { isRecord, parseJson } from "./guards.js";
import type { StorageLike } from "./types.js";

/**
 * BYOK key store. Keys live only here: in sessionStorage by default, in
 * localStorage only when the user explicitly remembers a key. They are
 * never part of settings, projects, or exports, and never logged.
 * The decision provider's key uses the id `decision:<providerId>`.
 */

export interface KeyStore {
  getKey(providerId: string): string | null;
  /** remember=true persists in localStorage; false keeps it session-only. */
  setKey(providerId: string, key: string, remember: boolean): void;
  clearKey(providerId: string): void;
  hasKey(providerId: string): boolean;
}

/** Storage id for a decision provider's key, namespaced from LLM providers. */
export function decisionKeyId(decisionProviderId: string): string {
  return `decision:${decisionProviderId}`;
}

type KeyRecord = Record<string, string>;

function readKeys(backend: StorageLike, storageKey: string): KeyRecord {
  const parsed = parseJson(backend.getItem(storageKey));
  if (!isRecord(parsed)) return {};
  const keys: KeyRecord = {};
  for (const [providerId, key] of Object.entries(parsed)) {
    if (typeof key === "string" && key !== "") keys[providerId] = key;
  }
  return keys;
}

function writeKeys(backend: StorageLike, storageKey: string, keys: KeyRecord): void {
  if (Object.keys(keys).length === 0) {
    backend.removeItem(storageKey);
  } else {
    backend.setItem(storageKey, JSON.stringify(keys));
  }
}

export function createKeyStore(sessionBackend: StorageLike, localBackend: StorageLike): KeyStore {
  const readSession = (): KeyRecord => readKeys(sessionBackend, STORAGE_KEYS.sessionKeys);
  const readRemembered = (): KeyRecord => readKeys(localBackend, STORAGE_KEYS.rememberedKeys);

  const removeFrom = (backend: StorageLike, storageKey: string, providerId: string): void => {
    const keys = readKeys(backend, storageKey);
    delete keys[providerId];
    writeKeys(backend, storageKey, keys);
  };

  const store: KeyStore = {
    getKey(providerId) {
      return readSession()[providerId] ?? readRemembered()[providerId] ?? null;
    },
    setKey(providerId, key, remember) {
      if (key === "") {
        store.clearKey(providerId);
        return;
      }
      // A key lives in exactly one place: remembering moves it out of the
      // session, un-remembering moves it out of persistent storage.
      const target = remember ? localBackend : sessionBackend;
      const targetKey = remember ? STORAGE_KEYS.rememberedKeys : STORAGE_KEYS.sessionKeys;
      const other = remember ? sessionBackend : localBackend;
      const otherKey = remember ? STORAGE_KEYS.sessionKeys : STORAGE_KEYS.rememberedKeys;
      removeFrom(other, otherKey, providerId);
      const keys = readKeys(target, targetKey);
      keys[providerId] = key;
      writeKeys(target, targetKey, keys);
    },
    clearKey(providerId) {
      removeFrom(sessionBackend, STORAGE_KEYS.sessionKeys, providerId);
      removeFrom(localBackend, STORAGE_KEYS.rememberedKeys, providerId);
    },
    hasKey(providerId) {
      return store.getKey(providerId) !== null;
    },
  };
  return store;
}

/** App-wide store: sessionStorage + localStorage (memory fallback off-browser). */
export const keyStore: KeyStore = createKeyStore(defaultSessionBackend(), defaultLocalBackend());
