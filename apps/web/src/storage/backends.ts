import type { StorageLike } from "./types.js";

/** In-memory StorageLike: Node/test backend and browser fallback. */
export function createMemoryBackend(): StorageLike {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
  };
}

const memoryLocal = createMemoryBackend();
const memorySession = createMemoryBackend();

function webStorage(kind: "localStorage" | "sessionStorage"): StorageLike | null {
  try {
    const storage = globalThis[kind];
    return storage === undefined ? null : storage;
  } catch {
    // Access itself can throw (blocked cookies/storage in some browsers).
    return null;
  }
}

/** localStorage when available, else a process-lifetime memory backend. */
export function defaultLocalBackend(): StorageLike {
  return webStorage("localStorage") ?? memoryLocal;
}

/** sessionStorage when available, else a process-lifetime memory backend. */
export function defaultSessionBackend(): StorageLike {
  return webStorage("sessionStorage") ?? memorySession;
}
