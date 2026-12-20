import {
  deleteStoredConversation,
  listStoredConversations,
  loadStoredConversation,
  saveConversation,
  type LoadedConversation,
} from "./projectTransfer";
import { accountStores } from "../account/stores";
import { NEW_CONVERSATION_TITLE } from "./config";
import { conversationTitle } from "./sessionMessages";
import type { ConversationSummary, ProjectSnapshot } from "./types";

/**
 * Persistence port for conversations: IndexedDB in real mode, an
 * in-memory map in mock mode (same list behavior, never touches the
 * user's stored work). Settings/provider stay global either way.
 */
export interface ConversationStore {
  loadAll(): Promise<readonly LoadedConversation[]>;
  load(id: string): Promise<LoadedConversation | null>;
  save(
    id: string,
    createdAt: string,
    snapshot: ProjectSnapshot,
  ): Promise<ConversationSummary | null>;
  remove(id: string): Promise<void>;
}

/**
 * Mock conversations live in one page-lifetime map shared by every
 * store instance, so duplicate/search (index.tsx) see the same mock
 * data as autosave (useConversations). Real mode uses IndexedDB.
 */
const mockMemory = new Map<string, LoadedConversation>();

export function createConversationStore(isMock: boolean): ConversationStore {
  if (!isMock) {
    return {
      loadAll: listStoredConversations,
      load: loadStoredConversation,
      save: saveConversation,
      remove: async (id) => {
        await deleteStoredConversation(id);
        // M5 tombstone: artifact sync propagates this deletion.
        accountStores.recordTombstone(id, new Date().toISOString());
      },
    };
  }
  const memory = mockMemory;
  return {
    loadAll: async () => [...memory.values()],
    load: async (id) => memory.get(id) ?? null,
    save: async (id, createdAt, snapshot) => {
      const summary = {
        id,
        title: conversationTitle(snapshot.messages, snapshot.scene),
        updatedAt: new Date().toISOString(),
      };
      memory.set(id, { summary, createdAt, snapshot });
      return summary;
    },
    remove: async (id) => {
      memory.delete(id);
    },
  };
}

export interface Conversations {
  readonly conversations: readonly ConversationSummary[];
  readonly currentId: string;
  newConversation(): Promise<void>;
  selectConversation(id: string): Promise<void>;
  deleteConversation(id: string): Promise<void>;
}

export interface ConversationHost {
  readonly isMock: boolean;
  snapshot(): ProjectSnapshot;
  applySnapshot(snapshot: ProjectSnapshot): void;
  resetFresh(): void;
  isPristineCurrent(): boolean;
}

let conversationCounter = 0;

export function newConversationId(isMock: boolean): string {
  conversationCounter += 1;
  return `${isMock ? "mock-" : ""}conv-${Date.now()}-${conversationCounter}`;
}

export function freshSummary(id: string): ConversationSummary {
  return { id, title: NEW_CONVERSATION_TITLE, updatedAt: new Date().toISOString() };
}

/**
 * Temporary (incognito) chat + discarded ids. The session glue
 * (useChatSession, another stream) does not forward conversation ops,
 * so the toggle (index/ChatPanel) and autosave (useConversations)
 * coordinate through this module seam. Temporary mode is memory +
 * sessionStorage only: a reload ends it and nothing was persisted.
 * Discarded ids stop a pending debounced autosave from resurrecting
 * a deleted or temporary conversation after the flag clears.
 */
const TEMPORARY_STORAGE_KEY = "manimize.temporary-chat";
let temporaryMode = false;
const discardedIds = new Set<string>();

export function isTemporaryMode(): boolean {
  return temporaryMode;
}

export function setTemporaryMode(enabled: boolean): void {
  temporaryMode = enabled;
  try {
    if (enabled) window.sessionStorage.setItem(TEMPORARY_STORAGE_KEY, "1");
    else window.sessionStorage.removeItem(TEMPORARY_STORAGE_KEY);
  } catch {
    // Memory flag above is the source of truth either way.
  }
}

export function markConversationDiscarded(id: string): void {
  discardedIds.add(id);
}

/** Autosave gate: never persist temporary or discarded conversations. */
export function shouldPersistConversation(id: string): boolean {
  return !temporaryMode && !discardedIds.has(id);
}
