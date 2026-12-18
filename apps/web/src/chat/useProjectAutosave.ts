import { useEffect, useRef, useState } from "react";
import { PROJECT_SAVE_DEBOUNCE_MS } from "./config";
import { loadProjectAutosave, saveProjectAutosave } from "./projectTransfer";
import type { ProjectSnapshot } from "./types";

/**
 * Restore-then-autosave. Saving is held until the restore attempt has
 * finished so the starter scene can never overwrite a saved project.
 * Mock mode neither restores nor saves (it must not clobber real work).
 */
export function useProjectAutosave(
  isMock: boolean,
  snapshot: () => ProjectSnapshot,
  onRestore: (saved: ProjectSnapshot) => void,
): void {
  const [ready, setReady] = useState(isMock);
  const restoreRef = useRef(onRestore);
  useEffect(() => {
    restoreRef.current = onRestore;
  });

  useEffect(() => {
    if (isMock) return;
    let cancelled = false;
    void loadProjectAutosave().then((saved) => {
      if (!cancelled && saved !== null && saved.messages.length > 0) {
        restoreRef.current(saved);
      }
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isMock]);

  useEffect(() => {
    if (isMock || !ready) return;
    const timer = window.setTimeout(() => {
      void saveProjectAutosave(snapshot());
    }, PROJECT_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [isMock, ready, snapshot]);
}
