import { STORAGE_KEYS } from "./config.js";
import {
  createReliabilityStore,
  type ModelOutcome,
  type ModelReliabilityRecord,
  type ReliabilityStorageAdapter,
  type ReliabilityStore,
  type ReliabilityWarning,
} from "./reliability.js";
import type { ProviderConfig } from "./types.js";

/**
 * Default reliability store: localStorage-backed through the adapter
 * seam in reliability.ts, in-memory where localStorage is unavailable
 * (tests, SSR, blocked storage). Selector code calls
 * reliabilityWarning(provider, model); generation records outcomes via
 * recordModelOutcome or its injected store.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface LocalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function localStorageAdapter(): ReliabilityStorageAdapter | null {
  const candidate: unknown = Reflect.get(globalThis, "localStorage");
  if (!isRecord(candidate)) return null;
  const getItem: unknown = Reflect.get(candidate, "getItem");
  const setItem: unknown = Reflect.get(candidate, "setItem");
  if (typeof getItem !== "function" || typeof setItem !== "function") return null;
  const storage: LocalStorageLike = {
    getItem: (key) => {
      const value: unknown = Reflect.apply(getItem, candidate, [key]);
      return typeof value === "string" ? value : null;
    },
    setItem: (key, value) => {
      Reflect.apply(setItem, candidate, [key, value]);
    },
  };
  return {
    read: () => {
      try {
        return storage.getItem(STORAGE_KEYS.modelReliability);
      } catch {
        return null;
      }
    },
    write: (value) => storage.setItem(STORAGE_KEYS.modelReliability, value),
  };
}

let sharedStore: ReliabilityStore | null = null;

/** Shared store backed by localStorage when available, else in-memory. */
export function defaultReliabilityStore(): ReliabilityStore {
  sharedStore ??= createReliabilityStore(localStorageAdapter());
  return sharedStore;
}

/**
 * Selector-facing warning for a provider/model, from the shared store
 * unless a store is passed. Null when the model has no concerning record.
 */
export function reliabilityWarning(
  provider: ProviderConfig | string,
  model: string,
  store: ReliabilityStore = defaultReliabilityStore(),
): ReliabilityWarning | null {
  return store.warning(provider, model);
}

/** Record one turn outcome in the shared store (or a passed store). */
export function recordModelOutcome(
  provider: ProviderConfig,
  outcome: ModelOutcome,
  store: ReliabilityStore = defaultReliabilityStore(),
): ModelReliabilityRecord {
  return store.record({ provider, outcome });
}
