import { useEffect, useMemo, useState } from "react";
import type { ChatSession } from "./controllerTypes";
import {
  duplicateMeta,
  loadConversationMeta,
  metaFor,
  rateMessage,
  removeConversationMeta,
  renameConversation,
  saveConversationMeta,
  togglePinned,
  type ConversationMetaMap,
  type MessageRating,
} from "./conversationMeta";
import { displayTitle } from "./conversationSearch";
import {
  createConversationStore,
  newConversationId,
  setTemporaryMode,
  type ConversationStore,
} from "./conversationStore";
import { buildSnapshot } from "./sessionSnapshot";
import type { ProjectSnapshot } from "./types";
import { isPristine } from "./sessionMessages";

// Open WebUI concepts over the session surface (meta sidecar, search
// index, duplicate, temporary chat); useChatSession does not forward
// these ops, so they compose here. Temporary mode gates autosave.

function currentSnapshot(session: ChatSession): ProjectSnapshot {
  return buildSnapshot({
    messages: session.messages,
    scene: session.scene,
    artifact: session.artifact,
    decisionLog: session.decisionLog,
    settings: session.settings.settings,
  });
}

function useMessageTextIndex(
  store: ConversationStore,
  session: ChatSession,
  drawerOpen: boolean,
  temporary: boolean,
): ReadonlyMap<string, string> {
  const [loadedText, setLoadedText] = useState<ReadonlyMap<string, string>>(new Map());
  const conversationCount = session.conversations.length;
  useEffect(() => {
    let cancelled = false;
    void store.loadAll().then((loaded) => {
      if (cancelled) return;
      setLoadedText(
        new Map(
          loaded.map((entry) => [
            entry.summary.id,
            entry.snapshot.messages.map((message) => message.text).join("\n"),
          ]),
        ),
      );
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [store, drawerOpen, conversationCount]);

  const { currentConversationId: currentId, messages } = session;
  return useMemo(() => {
    const merged = new Map(loadedText);
    if (temporary) merged.delete(currentId);
    else merged.set(currentId, messages.map((message) => message.text).join("\n"));
    return merged;
  }, [loadedText, temporary, currentId, messages]);
}

export function useChatExtras(session: ChatSession, drawerOpen: boolean) {
  const [meta, setMeta] = useState<ConversationMetaMap>(() => loadConversationMeta());
  const [temporary, setTemporary] = useState(false);
  const isMock = session.settings.isMock;
  const store = useMemo(() => createConversationStore(isMock), [isMock]);
  const currentId = session.currentConversationId;
  const messageTextById = useMessageTextIndex(store, session, drawerOpen, temporary);

  useEffect(() => {
    setTemporaryMode(false);
  }, []);

  const updateMeta = (next: ConversationMetaMap, persist = true): void => {
    setMeta(next);
    if (persist) saveConversationMeta(next);
  };

  const exitTemporary = async (): Promise<void> => {
    const tempId = currentId;
    setTemporaryMode(false);
    setTemporary(false);
    if ((await store.load(tempId)) !== null) return; // stored = a real chat
    updateMeta(removeConversationMeta(meta, tempId));
    await session.deleteConversation(tempId);
  };
  const toggleTemporary = async (): Promise<void> => {
    if (session.phase === "generating") return;
    if (temporary) return exitTemporary();
    await session.newConversation();
    setTemporaryMode(true);
    setTemporary(true);
  };
  const newConversation = async (): Promise<void> => {
    if (!temporary || isPristine(session.messages)) return session.newConversation();
    const tempId = currentId;
    await session.newConversation();
    updateMeta(removeConversationMeta(meta, tempId), false);
    await session.deleteConversation(tempId);
  };
  const selectConversation = async (id: string): Promise<void> => {
    if (temporary && id !== currentId) await exitTemporary();
    await session.selectConversation(id);
  };
  const duplicateConversation = async (id: string): Promise<void> => {
    if (temporary || session.phase === "generating") return;
    const snapshot =
      id === currentId ? currentSnapshot(session) : ((await store.load(id))?.snapshot ?? null);
    if (snapshot === null) return;
    const copyId = newConversationId(isMock);
    await store.save(copyId, new Date().toISOString(), snapshot);
    const source = session.conversations.find((entry) => entry.id === id);
    const copyTitle = `${source === undefined ? "Chat" : displayTitle(source, meta)} (copy)`;
    updateMeta(duplicateMeta(meta, id, copyId, copyTitle));
    await session.selectConversation(copyId);
  };

  return {
    meta,
    temporary,
    messageTextById,
    ratings: metaFor(meta, currentId).ratings,
    toggleTemporary: () => void toggleTemporary(),
    newConversation: () => void newConversation(),
    selectConversation: (id: string) => void selectConversation(id),
    deleteConversation: (id: string) => {
      updateMeta(removeConversationMeta(meta, id));
      void session.deleteConversation(id);
    },
    duplicateConversation: (id: string) => void duplicateConversation(id),
    togglePin: (id: string) => updateMeta(togglePinned(meta, id)),
    rename: (id: string, title: string) => updateMeta(renameConversation(meta, id, title)),
    rate: (messageId: string, rating: MessageRating) =>
      updateMeta(rateMessage(meta, currentId, messageId, rating), !temporary),
  };
}
