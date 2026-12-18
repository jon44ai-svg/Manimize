import { useCallback, useEffect, useRef, useState } from "react";
import { decisionKeyId, readSavedKey, removeSavedKey, writeSavedKey } from "./keyVault";
import type { SettingsView } from "./types";

/**
 * API-key drafts + saved-key refs. Drafts feed the password inputs; saved
 * values are held only in refs for sending and are never rendered back,
 * logged, or exported. Typing a key stores it immediately (session or
 * remembered, per the remember flag) so a reload mid-flow keeps working.
 */
export interface KeyDraftsController {
  readonly keyDraft: string;
  readonly decisionKeyDraft: string;
  readonly hasSavedKey: boolean;
  readonly hasSavedDecisionKey: boolean;
  loadSavedKeys(view: SettingsView): Promise<void>;
  onProviderSelected(id: string): void;
  onDecisionSelected(id: string): void;
  setKeyDraft(key: string): void;
  clearKey(): void;
  setDecisionKeyDraft(key: string): void;
  clearDecisionKey(): void;
  rewriteRemember(remember: boolean): void;
  resolveApiKey(): string | null;
  resolveDecisionApiKey(): string | null;
}

export function useKeyDrafts(getSettings: () => SettingsView): KeyDraftsController {
  const [keyDraft, setKeyDraftState] = useState("");
  const [decisionKeyDraft, setDecisionKeyDraftState] = useState("");
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [hasSavedDecisionKey, setHasSavedDecisionKey] = useState(false);
  const savedKeyRef = useRef<string | null>(null);
  const savedDecisionKeyRef = useRef<string | null>(null);
  const keyDraftRef = useRef(keyDraft);
  const decisionKeyDraftRef = useRef(decisionKeyDraft);
  useEffect(() => {
    keyDraftRef.current = keyDraft;
    decisionKeyDraftRef.current = decisionKeyDraft;
  });

  const resolveApiKey = useCallback(
    () => (keyDraftRef.current.length > 0 ? keyDraftRef.current : savedKeyRef.current),
    [],
  );
  const resolveDecisionApiKey = useCallback(
    () =>
      decisionKeyDraftRef.current.length > 0
        ? decisionKeyDraftRef.current
        : savedDecisionKeyRef.current,
    [],
  );

  const loadSavedKeys = useCallback(async (view: SettingsView) => {
    const [key, decisionKey] = await Promise.all([
      readSavedKey(view.provider.id),
      readSavedKey(decisionKeyId(view.decisionProvider.id)),
    ]);
    savedKeyRef.current = key;
    savedDecisionKeyRef.current = decisionKey;
    setHasSavedKey(key !== null);
    setHasSavedDecisionKey(decisionKey !== null);
  }, []);

  const onProviderSelected = useCallback((id: string) => {
    setKeyDraftState("");
    void readSavedKey(id).then((key) => {
      savedKeyRef.current = key;
      setHasSavedKey(key !== null);
    });
  }, []);

  const onDecisionSelected = useCallback((id: string) => {
    setDecisionKeyDraftState("");
    void readSavedKey(decisionKeyId(id)).then((key) => {
      savedDecisionKeyRef.current = key;
      setHasSavedDecisionKey(key !== null);
    });
  }, []);

  const persistDraft = useCallback(
    (id: string, key: string) => {
      if (key.length > 0) void writeSavedKey(id, key, getSettings().rememberKey);
    },
    [getSettings],
  );

  const setKeyDraft = useCallback(
    (key: string) => {
      setKeyDraftState(key);
      persistDraft(getSettings().provider.id, key);
      if (key.length > 0) setHasSavedKey(true);
    },
    [getSettings, persistDraft],
  );

  const setDecisionKeyDraft = useCallback(
    (key: string) => {
      setDecisionKeyDraftState(key);
      persistDraft(decisionKeyId(getSettings().decisionProvider.id), key);
      if (key.length > 0) setHasSavedDecisionKey(true);
    },
    [getSettings, persistDraft],
  );

  const clearKey = useCallback(() => {
    setKeyDraftState("");
    savedKeyRef.current = null;
    setHasSavedKey(false);
    void removeSavedKey(getSettings().provider.id);
  }, [getSettings]);

  const clearDecisionKey = useCallback(() => {
    setDecisionKeyDraftState("");
    savedDecisionKeyRef.current = null;
    setHasSavedDecisionKey(false);
    void removeSavedKey(decisionKeyId(getSettings().decisionProvider.id));
  }, [getSettings]);

  const rewriteRemember = useCallback(
    (remember: boolean) => {
      const key = resolveApiKey();
      if (key !== null) void writeSavedKey(getSettings().provider.id, key, remember);
      const decisionKey = resolveDecisionApiKey();
      if (decisionKey !== null) {
        void writeSavedKey(decisionKeyId(getSettings().decisionProvider.id), decisionKey, remember);
      }
    },
    [getSettings, resolveApiKey, resolveDecisionApiKey],
  );

  return {
    keyDraft,
    decisionKeyDraft,
    hasSavedKey,
    hasSavedDecisionKey,
    loadSavedKeys,
    onProviderSelected,
    onDecisionSelected,
    setKeyDraft,
    clearKey,
    setDecisionKeyDraft,
    clearDecisionKey,
    rewriteRemember,
    resolveApiKey,
    resolveDecisionApiKey,
  };
}
