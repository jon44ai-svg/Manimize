import type { Scene } from "@manimize/ir";
import type { DecisionLogEntry, DecisionProviderConfig, ProviderConfig } from "@manimize/llm";

/**
 * UI-side view types for the chat page. Everything crossing sibling seams
 * (llm pipeline, storage) is normalized into these shapes at runtime
 * (see normalize.ts / normalizeStorage.ts) instead of trusting an
 * assumed wire shape.
 */

export type ChatRole = "user" | "assistant" | "system";

/**
 * Mirror of the frozen @manimize/llm TokenUsage contract (Stream H):
 * every field is explicitly null when the provider did not report it.
 * The local llm package may still emit only input/output tokens;
 * normalize.ts adapts at the boundary and fills the rest with null.
 */
export interface UsageView {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly reasoningTokens: number | null;
}

export type TurnOutcome =
  | "scene"
  | "patch"
  | "explain"
  | "clarify"
  | "python"
  | "failed"
  | "cancelled"
  | "unknown";

/** Python escape-hatch code + run status shown on the chat turn. */
export interface PythonRunView {
  readonly code: string;
  readonly status: "ok" | "error" | "unavailable";
  readonly message: string | null;
  readonly durationMs: number | null;
}

/** One generation turn's collapsed status summary (attempts, repairs, errors). */
export interface TurnStatusView {
  readonly outcome: TurnOutcome;
  /** LLM calls made (initial + repairs); null when never reported. */
  readonly attempts: number | null;
  readonly elapsedMs: number | null;
  /** "Provider name · model" the turn ran against. */
  readonly providerLabel: string;
  /** Expandable detail lines: status trail, validation issues, raw output. */
  readonly detail: readonly string[];
}

export interface ChatMessageView {
  readonly id: string;
  readonly role: ChatRole;
  readonly text: string;
  readonly at: string;
  /** Turn usage for assistant replies; null for user/greeting messages. */
  readonly usage: UsageView | null;
  /** Scene this reply built/patched (inline scene card); null otherwise. */
  readonly scene: Scene | null;
  /** Python code this reply ran (code card); null otherwise. */
  readonly python: PythonRunView | null;
  /** Collapsed turn status for assistant replies; null otherwise. */
  readonly turn: TurnStatusView | null;
}

export type GenerationPhase = "idle" | "generating" | "error";
export type PanelId = "chat" | "stage" | "settings" | "inspector";

export interface SettingsView {
  readonly provider: ProviderConfig;
  readonly decisionEnabled: boolean;
  readonly decisionProvider: DecisionProviderConfig;
  readonly rememberKey: boolean;
  // Toggled-off provider ids (hidden from selector). Optional for backward
  // compat: older records omit them = all enabled; transitions always set
  // both. Read via providerVisibility.disabledChatIds/disabledDecisionIds.
  readonly disabledProviderIds?: readonly string[];
  readonly disabledDecisionProviderIds?: readonly string[];
}

/** Export/import + autosave snapshot. Keys are absent by construction. */
export interface ProjectSnapshot {
  readonly version: 1;
  readonly exportedAt: string;
  readonly messages: readonly ChatMessageView[];
  readonly scene: Scene;
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly provider: ProviderConfig;
  readonly decisionProvider: DecisionProviderConfig | null;
}

/** Conversation list row (one persisted project). */
export interface ConversationSummary {
  readonly id: string;
  readonly title: string;
  readonly updatedAt: string;
}

export type GenerationKind =
  | "scene"
  | "patch"
  | "explain"
  | "clarify"
  | "python"
  | "error"
  | "unknown";

/** Normalized result of one generateScene call, whatever shape it returns. */
export interface GenerationOutcomeView {
  readonly kind: GenerationKind;
  readonly scene: Scene | null;
  readonly python: PythonRunView | null;
  readonly text: string | null;
  readonly note: string | null;
  readonly rawText: string | null;
  readonly usage: UsageView | null;
  /** LLM calls made (initial + repairs); null when unreported. */
  readonly attempts: number | null;
  /** Validation/repair issues from the final attempt, human-readable. */
  readonly issues: readonly string[];
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly templateHint: string | null;
}

/** Normalized streaming event from generateScene's onEvent callback. */
export type GenerationEventView =
  | { readonly type: "status"; readonly message: string }
  | { readonly type: "text-delta"; readonly delta: string }
  | { readonly type: "partial-scene"; readonly scene: Scene }
  | { readonly type: "decision"; readonly entry: DecisionLogEntry }
  | { readonly type: "usage"; readonly usage: UsageView; readonly attempt: number | null }
  | {
      readonly type: "python";
      readonly status: "running" | "ok" | "error";
      readonly message: string | null;
    }
  | { readonly type: "ignored" };

export interface GenerationErrorView {
  readonly message: string;
  readonly rawText: string | null;
}
