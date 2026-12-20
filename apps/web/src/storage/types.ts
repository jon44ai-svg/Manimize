import type { Artifact, Scene } from "@manimize/ir";
import type { DecisionLogEntry, DecisionProviderConfig, ProviderConfig } from "@manimize/llm";

/**
 * Persisted shapes for M2 chat. Absence is explicit (null), matching the
 * llm contract. API keys are deliberately absent from every type here:
 * they live only in the key store (keys.ts) and can never be exported.
 */

/** Provider/decision configuration. Contains no key material. */
export interface AppSettings {
  /** Global custom user prompt/customization (prompt layer 2); "" = none. */
  readonly customUserPrompt: string;
  readonly providers: readonly ProviderConfig[];
  readonly selectedProviderId: string | null;
  readonly decisionProvider: DecisionProviderConfig | null;
  readonly decisionEnabled: boolean;
}

/** Persisted token/cost usage; mirrors the llm TokenUsage contract. */
export interface StoredUsage {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly reasoningTokens: number | null;
}

export type StoredTurnOutcome =
  | "scene"
  | "patch"
  | "artifact"
  | "artifact-patch"
  | "explain"
  | "clarify"
  | "python"
  | "failed"
  | "cancelled"
  | "unknown";

/** Persisted collapsed turn status (attempts/repairs/errors summary). */
export interface StoredTurn {
  readonly outcome: StoredTurnOutcome;
  readonly attempts: number | null;
  readonly elapsedMs: number | null;
  readonly providerLabel: string;
  readonly detail: readonly string[];
}

/** Persisted Python escape-hatch code + run status for a turn. */
export interface StoredPythonRun {
  readonly code: string;
  readonly status: "ok" | "error" | "unavailable";
  readonly message: string | null;
  readonly durationMs: number | null;
}

export interface StoredMessage {
  readonly id: string;
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
  /** ISO-8601 timestamp. */
  readonly at: string;
  /**
   * Turn extras for assistant replies. Optional at the persistence
   * boundary: records written before they existed (and the share-link
   * adoption slot) omit them; parseStoredMessage fills explicit nulls.
   */
  readonly usage?: StoredUsage | null;
  readonly scene?: Scene | null;
  /** Artifact this reply created/patched; absent on older records. */
  readonly artifact?: Artifact | null;
  readonly python?: StoredPythonRun | null;
  readonly turn?: StoredTurn | null;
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
  /**
   * The conversation's artifact (multi-diagram document). Null only when
   * scene is null; older records without it are migrated from scene on
   * parse, so readers always see the artifact when a scene exists.
   */
  readonly artifact: Artifact | null;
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
