import type { Scene } from "@manimize/ir";
import type { DecisionLogEntry, DecisionProviderConfig, ProviderConfig } from "@manimize/llm";

/**
 * UI-side view types for the chat page (stream D).
 *
 * The generation/storage/platform modules are built by sibling streams, so
 * everything crossing those seams is normalized into these shapes at runtime
 * (see normalize.ts) instead of trusting an assumed wire shape. Assumed
 * import shapes are documented in useChatSession.ts / useSettings.ts.
 */

export type ChatRole = "user" | "assistant" | "system";

export interface ChatMessageView {
  readonly id: string;
  readonly role: ChatRole;
  readonly text: string;
  readonly at: string;
}

export type GenerationPhase = "idle" | "generating" | "error";

export interface UsageView {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
}

export type PanelId = "chat" | "stage" | "settings" | "inspector";

export interface SettingsView {
  readonly provider: ProviderConfig;
  readonly decisionEnabled: boolean;
  readonly decisionProvider: DecisionProviderConfig;
  readonly rememberKey: boolean;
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

export type GenerationKind = "scene" | "patch" | "explain" | "clarify" | "error" | "unknown";

/** Normalized result of one generateScene call, whatever shape it returns. */
export interface GenerationOutcomeView {
  readonly kind: GenerationKind;
  readonly scene: Scene | null;
  readonly text: string | null;
  readonly note: string | null;
  readonly rawText: string | null;
  readonly usage: UsageView | null;
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly templateHint: string | null;
}

/** Normalized streaming event from generateScene's onEvent callback. */
export type GenerationEventView =
  | { readonly type: "status"; readonly message: string }
  | { readonly type: "text-delta"; readonly delta: string }
  | { readonly type: "partial-scene"; readonly scene: Scene }
  | { readonly type: "decision"; readonly entry: DecisionLogEntry }
  | { readonly type: "usage"; readonly usage: UsageView }
  | { readonly type: "ignored" };

export interface GenerationErrorView {
  readonly message: string;
  readonly rawText: string | null;
}
