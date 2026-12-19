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
  const memory = new Map<string, LoadedConversation>();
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
