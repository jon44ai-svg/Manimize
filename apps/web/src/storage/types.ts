import type { Scene } from "@manimize/ir";
import type { DecisionLogEntry, DecisionProviderConfig, ProviderConfig } from "@manimize/llm";

/**
 * Persisted shapes for M2 chat. Absence is explicit (null), matching the
 * llm contract. API keys are deliberately absent from every type here:
 * they live only in the key store (keys.ts) and can never be exported.
 */

/** Provider/decision configuration. Contains no key material. */
export interface AppSettings {
  readonly providers: readonly ProviderConfig[];
  readonly selectedProviderId: string | null;
  readonly decisionProvider: DecisionProviderConfig | null;
  readonly decisionEnabled: boolean;
}

export interface StoredMessage {
  readonly id: string;
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
  /** ISO-8601 timestamp. */
  readonly at: string;
}

/** One undoable scene state, identified by its content hash. */
export interface SceneSnapshot {
  readonly hash: string;
  readonly scene: Scene;
  /** ISO-8601 timestamp. */
  readonly at: string;
}

export interface ChatProject {
  readonly id: string;
  readonly title: string;
  /** ISO-8601 timestamps. */
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly messages: readonly StoredMessage[];
  readonly scene: Scene | null;
  readonly snapshots: readonly SceneSnapshot[];
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly sliderValues: Readonly<Record<string, number>>;
}

/** Minimal Web Storage surface; injectable so tests run in Node. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Project persistence port (IndexedDB or in-memory adapter). */
export interface ProjectStore {
  /** All projects, most recently updated first. */
  list(): Promise<ChatProject[]>;
  get(id: string): Promise<ChatProject | null>;
  save(project: ChatProject): Promise<void>;
  delete(id: string): Promise<void>;
}
