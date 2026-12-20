import { useCallback, useEffect, useRef, useState } from "react";
import { readSavedKey, readSavedKeySync, removeSavedKey, writeSavedKey } from "../keyVault";

/**
 * One API-key slot: a draft for the password input plus a saved value held
 * only in a ref for sending. Saved values are never rendered back, logged,
 * or exported. Typing stores immediately (session or remembered, per the
 * remember flag) so a reload mid-flow keeps working.
 */
export interface KeySlot {
  readonly draft: string;
  readonly hasSaved: boolean;
  setDraft(key: string): void;
  clear(): void;
  resolve(): string | null;
  loadSaved(id: string): Promise<void>;
  select(id: string): void;
  /** Adopt an existing key value into this slot under the given vault id. */
  adopt(key: string, id: string): void;
  rewriteRemember(remember: boolean): void;
}

export function useKeySlot(vaultId: () => string, remember: () => boolean): KeySlot {
  // Synchronous hydration: saved-key state is correct on first paint.
  const [initialSaved] = useState(() => readSavedKeySync(vaultId()));
  const [draft, setDraftState] = useState("");
  const [hasSaved, setHasSaved] = useState(initialSaved !== null);
  const savedRef = useRef<string | null>(initialSaved);
  // Generation guard: a slow async load for a previous provider (or a
  // key the user just typed/cleared) must never overwrite newer state.
  const generationRef = useRef(0);
  const draftRef = useRef(draft);
  const vaultIdRef = useRef(vaultId);
  const rememberRef = useRef(remember);
  useEffect(() => {
    draftRef.current = draft;
    vaultIdRef.current = vaultId;
    rememberRef.current = remember;
  });

  const resolve = useCallback(
    () => (draftRef.current.length > 0 ? draftRef.current : savedRef.current),
    [],
  );

  const loadSaved = useCallback(async (id: string) => {
    const generation = ++generationRef.current;
    const syncKey = readSavedKeySync(id);
    savedRef.current = syncKey;
    setHasSaved(syncKey !== null);
    const key = await readSavedKey(id);
    if (generation !== generationRef.current) return;
    savedRef.current = key;
    setHasSaved(key !== null);
  }, []);

  const select = useCallback(
    (id: string) => {
      setDraftState("");
      void loadSaved(id);
    },
    [loadSaved],
  );

  const setDraft = useCallback((key: string) => {
    generationRef.current += 1;
    setDraftState(key);
    if (key.length > 0) {
      void writeSavedKey(vaultIdRef.current(), key, rememberRef.current());
      setHasSaved(true);
    }
  }, []);

  const clear = useCallback(() => {
    generationRef.current += 1;
    setDraftState("");
    savedRef.current = null;
    setHasSaved(false);
    void removeSavedKey(vaultIdRef.current());
  }, []);

  const adopt = useCallback((key: string, id: string) => {
    generationRef.current += 1;
    savedRef.current = key;
    setDraftState("");
    setHasSaved(true);
    void writeSavedKey(id, key, rememberRef.current());
  }, []);

  const rewriteRemember = useCallback(
    (nextRemember: boolean) => {
      const key = resolve();
      if (key !== null) void writeSavedKey(vaultIdRef.current(), key, nextRemember);
    },
    [resolve],
  );

  return { draft, hasSaved, setDraft, clear, resolve, loadSaved, select, adopt, rewriteRemember };
}
