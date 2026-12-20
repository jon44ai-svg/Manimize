import type { Artifact, Scene } from "@manimize/ir";
import type { DecisionLogEntry, DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import type {
  ChatMessageView,
  ConversationSummary,
  GenerationErrorView,
  GenerationPhase,
  SettingsView,
  UsageView,
} from "./types";

/** Controller surfaces the panels consume (implemented by the hooks). */

/** Settings + key-draft surface the panels consume (see useSettings). */
export interface SettingsController {
  readonly settings: SettingsView;
  readonly isMock: boolean;
  /** False only while persisted settings/keys are still loading; UI
   * must show a loading state then, never false "no key/no model". */
  readonly hydrated: boolean;
  readonly keyDraft: string;
  readonly decisionKeyDraft: string;
  readonly hasSavedKey: boolean;
  readonly hasSavedDecisionKey: boolean;
  readonly models: readonly string[];
  readonly modelListError: string | null;
  readonly fetchingModels: boolean;
  readonly fetchingModelsSince: number | null;
  /** Cache/built-in provenance of `models`; null for a live list. */
  readonly modelListSourceLabel: string | null;
  selectProvider(id: string): void;
  editProvider(patch: Partial<ProviderConfig>): void;
  setModel(model: string): void;
  setKeyDraft(key: string): void;
  clearKey(): void;
  setRememberKey(remember: boolean): void;
  setDecisionEnabled(enabled: boolean): void;
  selectDecisionPreset(id: string): void;
  editDecisionProvider(patch: Partial<DecisionProviderConfig>): void;
  setDecisionModel(model: string): void;
  setDecisionKeyDraft(key: string): void;
  clearDecisionKey(): void;
  fetchModels(): Promise<void>;
  cancelFetchModels(): void;
  applyImportedSettings(
    provider: ProviderConfig,
    decisionProvider: DecisionProviderConfig | null,
  ): void;
  resolveApiKey(): string | null;
  resolveDecisionApiKey(): string | null;
}

/** Whole chat-page session surface (see useChatSession). */
export interface ChatSession {
  readonly settings: SettingsController & {
    setProviderEnabled(id: string, enabled: boolean): string | null;
    setDecisionProviderEnabled(id: string, enabled: boolean): string | null;
    useOpenRouterKey(): boolean;
    setCustomUserPrompt(prompt: string): void;
  };
  readonly messages: readonly ChatMessageView[];
  readonly phase: GenerationPhase;
  readonly statusText: string;
  readonly streamingText: string;
  readonly error: GenerationErrorView | null;
  readonly usage: UsageView | null;
  /** Epoch ms the live turn started; null when not generating. */
  readonly startedAt: number | null;
  readonly scene: Scene;
  /** The conversation's artifact; scene is its first diagram. */
  readonly artifact: Artifact;
  readonly previewScene: Scene | null;
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly templateHint: string | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly conversations: readonly ConversationSummary[];
  readonly currentConversationId: string;
  newConversation(): Promise<void>;
  selectConversation(id: string): Promise<void>;
  deleteConversation(id: string): Promise<void>;
  send(prompt: string): Promise<void>;
  cancel(): void;
  undo(): void;
  replaceScene(scene: Scene): void;
  /** Replace the whole artifact (import/edit); stage follows first diagram. */
  replaceArtifact(artifact: Artifact): void;
  redo(): void;
  exportFile(): Promise<void>;
  importFile(file: File): Promise<void>;
}

/** Context the session lends one generation turn. */
export interface TurnContext {
  readonly settings: SettingsController;
  readonly messages: readonly ChatMessageView[];
  readonly scene: Scene;
  readonly artifact: Artifact;
  appendMessages(messages: readonly ChatMessageView[]): void;
  onScene(scene: Scene): void;
  onArtifact(artifact: Artifact): void;
  onDecisionEntries(entries: readonly DecisionLogEntry[]): void;
  onTemplateHint(hint: string): void;
}

export interface GenerationTurn {
  readonly phase: GenerationPhase;
  readonly statusText: string;
  readonly streamingText: string;
  readonly error: GenerationErrorView | null;
  readonly usage: UsageView | null;
  readonly previewScene: Scene | null;
  /** Epoch ms the live turn started; null when not generating. */
  readonly startedAt: number | null;
  setStatusText(text: string): void;
  /** Back to a fresh idle turn (conversation switch / new chat). */
  reset(): void;
  setPhase(phase: GenerationPhase): void;
  setError(error: GenerationErrorView | null): void;
  clearPreview(): void;
  fail(settings: SettingsController, message: string, rawText: string | null): void;
  send(prompt: string, context: TurnContext): Promise<void>;
  cancel(): void;
}
