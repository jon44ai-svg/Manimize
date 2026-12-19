import { useCallback, useEffect, useRef, useState } from "react";
import { readSavedKey, removeSavedKey, writeSavedKey } from "../keyVault";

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
  const [draft, setDraftState] = useState("");
  const [hasSaved, setHasSaved] = useState(false);
  const savedRef = useRef<string | null>(null);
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
    const key = await readSavedKey(id);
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
    setDraftState(key);
    if (key.length > 0) {
      void writeSavedKey(vaultIdRef.current(), key, rememberRef.current());
      setHasSaved(true);
    }
  }, []);

  const clear = useCallback(() => {
    setDraftState("");
    savedRef.current = null;
    setHasSaved(false);
    void removeSavedKey(vaultIdRef.current());
  }, []);

  const adopt = useCallback((key: string, id: string) => {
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
