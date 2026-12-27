import { useCallback, useEffect, useRef, useState } from "react";
import { PROJECT_SAVE_DEBOUNCE_MS } from "./config";
import {
  createConversationStore,
  freshSummary,
  markConversationDiscarded,
  newConversationId,
  shouldPersistConversation,
  type ConversationHost,
  type Conversations,
} from "./conversationStore";
import type { LoadedConversation } from "./projectTransfer";
import { conversationTitle } from "./sessionMessages";
import type { ConversationSummary } from "./types";

// Conversation list + autosave (IndexedDB real, in-memory mock).
export function useConversations(host: ConversationHost): Conversations {
  const [currentId, setCurrentId] = useState(() => newConversationId(host.isMock));
  const [conversations, setConversations] = useState<readonly ConversationSummary[]>(() => [
    freshSummary(currentId),
  ]);
  const hostRef = useRef(host);
  const currentIdRef = useRef(currentId);
  const readyRef = useRef(false);
  const createdAtRef = useRef(new Map<string, string>());
  const persistedRef = useRef(new Set<string>());
  const storeRef = useRef(createConversationStore(host.isMock));
  useEffect(() => {
    hostRef.current = host;
    currentIdRef.current = currentId;
  });

  const upsertSummary = useCallback((summary: ConversationSummary) => {
    setConversations((prev) =>
      [summary, ...prev.filter((entry) => entry.id !== summary.id)].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    );
  }, []);

  const saveCurrent = useCallback(async (): Promise<void> => {
    const id = currentIdRef.current;
    if (!shouldPersistConversation(id)) return;
    if (hostRef.current.isPristineCurrent() && !persistedRef.current.has(id)) return;
    const createdAt = createdAtRef.current.get(id) ?? new Date().toISOString();
    createdAtRef.current.set(id, createdAt);
    const summary = await storeRef.current.save(id, createdAt, hostRef.current.snapshot());
    if (summary !== null) {
      persistedRef.current.add(id);
      upsertSummary(summary);
    }
  }, [upsertSummary]);

  useEffect(() => {
    let cancelled = false;
    void storeRef.current.loadAll().then((stored) => {
      if (cancelled) return;
      const first = stored[0];
      if (first !== undefined) {
        for (const entry of stored) {
          createdAtRef.current.set(entry.summary.id, entry.createdAt);
          persistedRef.current.add(entry.summary.id);
        }
        setConversations(stored.map((entry) => entry.summary));
        setCurrentId(first.summary.id);
        currentIdRef.current = first.summary.id;
        hostRef.current.applySnapshot(first.snapshot);
      }
      readyRef.current = true;
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only
  }, []);

  // Debounced autosave; snapshot identity is the change signal.
  const snapshot = host.snapshot;
  useEffect(() => {
    // Temporary chat: no autosave, title never enters the list.
    if (!readyRef.current || !shouldPersistConversation(currentIdRef.current)) return;
    // Title tracks the first prompt immediately, not after autosave.
    const current = snapshot();
    const title = conversationTitle(current.messages, current.scene);
    setConversations((prev) =>
      prev.map((entry) =>
        entry.id === currentIdRef.current && entry.title !== title ? { ...entry, title } : entry,
      ),
    );
    const timer = window.setTimeout(() => void saveCurrent(), PROJECT_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [snapshot, saveCurrent]);

  const startFresh = useCallback(() => {
    const id = newConversationId(hostRef.current.isMock);
    createdAtRef.current.set(id, new Date().toISOString());
    setCurrentId(id);
    currentIdRef.current = id;
    upsertSummary(freshSummary(id));
    hostRef.current.resetFresh();
  }, [upsertSummary]);

  const applyLoaded = useCallback((loaded: LoadedConversation) => {
    createdAtRef.current.set(loaded.summary.id, loaded.createdAt);
    setCurrentId(loaded.summary.id);
    currentIdRef.current = loaded.summary.id;
    hostRef.current.applySnapshot(loaded.snapshot);
  }, []);

  const newConversation = useCallback(async () => {
    const stored = persistedRef.current.has(currentIdRef.current); // never reuse a stored chat
    if (hostRef.current.isPristineCurrent() && !stored) return;
    await saveCurrent();
    startFresh();
  }, [saveCurrent, startFresh]);

  const selectConversation = useCallback(
    async (id: string) => {
      if (id === currentIdRef.current) return;
      await saveCurrent();
      const loaded = await storeRef.current.load(id);
      if (loaded !== null) applyLoaded(loaded);
    },
    [saveCurrent, applyLoaded],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      markConversationDiscarded(id);
      persistedRef.current.delete(id);
      createdAtRef.current.delete(id);
      await storeRef.current.remove(id);
      const remaining = conversations.filter((entry) => entry.id !== id);
      setConversations(remaining);
      if (id !== currentIdRef.current) return;
      const next = remaining[0];
      if (next === undefined) {
        startFresh();
        return;
      }
      const loaded = await storeRef.current.load(next.id);
      if (loaded === null) startFresh();
      else applyLoaded(loaded);
    },
    [conversations, startFresh, applyLoaded],
  );

  return { conversations, currentId, newConversation, selectConversation, deleteConversation };
}
