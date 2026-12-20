import { LOG_MAX_ENTRIES, LOG_MAX_SERIALIZED_CHARS, LOG_STORAGE_KEY } from "./config";
import { buildLogEntry, parseLogEntry } from "./normalize";
import type { LogEntry, LogEntryInput } from "./types";
import { defaultLocalBackend } from "../storage/backends";
import { parseJson } from "../storage/guards";
import type { StorageLike } from "../storage/types";

/**
 * Structured local log store: an in-memory ring buffer persisted to
 * localStorage (memory fallback off-browser, via the existing storage
 * backends). Oldest entries evict first when the entry-count or
 * serialized-size cap is exceeded. Persistence failures (quota, blocked
 * storage) degrade to in-memory only — logging never breaks the app.
 */

export interface LogStore {
  /** Append one entry (redacted + capped); returns the stored entry. */
  append(input: LogEntryInput): LogEntry;
  /** Current entries, oldest first. Stable reference between mutations. */
  entries(): readonly LogEntry[];
  clear(): void;
  /** Subscribe to mutations; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export interface LogStoreOptions {
  readonly backend?: StorageLike;
  readonly maxEntries?: number;
  readonly maxSerializedChars?: number;
}

function loadPersisted(backend: StorageLike): LogEntry[] {
  const parsed = parseJson(backend.getItem(LOG_STORAGE_KEY));
  if (!Array.isArray(parsed)) return [];
  const entries: LogEntry[] = [];
  for (const raw of parsed) {
    const entry = parseLogEntry(raw);
    if (entry !== null) entries.push(entry);
  }
  return entries;
}

function evictToCaps(
  entries: readonly LogEntry[],
  maxEntries: number,
  maxSerializedChars: number,
): LogEntry[] {
  let kept = entries.slice(-maxEntries);
  while (kept.length > 1 && JSON.stringify(kept).length > maxSerializedChars) {
    kept = kept.slice(1);
  }
  return kept;
}

export function createLogStore(options: LogStoreOptions = {}): LogStore {
  const backend = options.backend ?? defaultLocalBackend();
  const maxEntries = options.maxEntries ?? LOG_MAX_ENTRIES;
  const maxSerializedChars = options.maxSerializedChars ?? LOG_MAX_SERIALIZED_CHARS;
  const listeners = new Set<() => void>();
  let current: readonly LogEntry[] = evictToCaps(
    loadPersisted(backend),
    maxEntries,
    maxSerializedChars,
  );

  const persistAndNotify = (): void => {
    try {
      if (current.length === 0) backend.removeItem(LOG_STORAGE_KEY);
      else backend.setItem(LOG_STORAGE_KEY, JSON.stringify(current));
    } catch {
      // Quota/blocked storage: keep serving from memory.
    }
    for (const listener of listeners) listener();
  };

  return {
    append(input) {
      const entry = buildLogEntry(input);
      current = evictToCaps([...current, entry], maxEntries, maxSerializedChars);
      persistAndNotify();
      return entry;
    },
    entries() {
      return current;
    },
    clear() {
      current = [];
      persistAndNotify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** App-wide log store singleton (localStorage-backed in the browser). */
export const logStore: LogStore = createLogStore();
