import { useSyncExternalStore } from "react";
import { logStore } from "./store";
import type { LogEntry } from "./types";

/** Live view of the app-wide log store (oldest first), re-rendering on append/clear. */
export function useLogEntries(): readonly LogEntry[] {
  return useSyncExternalStore(
    (onStoreChange) => logStore.subscribe(onStoreChange),
    () => logStore.entries(),
    () => logStore.entries(),
  );
}
