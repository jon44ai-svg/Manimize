import { reliabilityWarning } from "@manimize/llm";
import { ChatError } from "./ChatError";
import { Composer } from "./Composer";
import { ExamplePrompts } from "./ExamplePrompts";
import { FirstRunHint } from "./FirstRunHint";
import { MessageList } from "./MessageList";
import { ModelSelector } from "./ModelSelector";
import { formatUsage, sumMessageUsage, usageTitle } from "./usage";
import type { SettingsController } from "./controllerTypes";
import type { MessageRating } from "./conversationMeta";
import type { ChatMessageView, GenerationErrorView, GenerationPhase, UsageView } from "./types";

export interface ChatPanelProps {
  readonly messages: readonly ChatMessageView[];
  readonly phase: GenerationPhase;
  readonly statusText: string;
  readonly streamingText: string;
  readonly error: GenerationErrorView | null;
  /** Live turn usage (cumulative); folded into the session total. */
  readonly usage: UsageView | null;
  readonly startedAt: number | null;
  readonly settings: SettingsController;
  readonly conversationId: string;
  readonly temporary: boolean;
  readonly ratings: Readonly<Record<string, MessageRating>>;
  onSend(prompt: string): void;
  onRate(messageId: string, rating: MessageRating): void;
  onToggleTemporary(): void;
  onNewConversation(): void;
  onCancel(): void;
  onOpenConversations(): void;
  onOpenSettings(): void;
  onOpenStage(): void;
  onExport(): void;
  onShare(): void;
}

export function ChatPanel(props: ChatPanelProps) {
  const generating = props.phase === "generating";
  const lastMessage = props.messages[props.messages.length - 1];
  const currentFailureId =
    props.phase === "error" && lastMessage?.turn?.outcome === "failed" ? lastMessage.id : null;
  // Live error box only for failures with no turn message (validation,
  // import); turn failures render as their collapsed history card.
  const showErrorBox = props.error !== null && currentFailureId === null;
  const total = sumMessageUsage(props.messages, generating ? props.usage : null);
  // First-run empty state: until the provider can actually generate,
  // the next action is setup, not an example prompt that would fail.
  const provider = props.settings.settings.provider;
  const needsKey =
    props.settings.hydrated && provider.requiresKey && props.settings.resolveApiKey() === null;
  const needsModel = props.settings.hydrated && provider.model.trim().length === 0;
  const showFirstRunHint = props.messages.length <= 1 && !generating && (needsKey || needsModel);

  return (
    <section className="chat-panel" aria-label="Chat">
      <div className="chat-panel-head">
        <button
          type="button"
          data-testid="conversation-open"
          className="conversation-open"
          aria-label="Open conversation list"
          onClick={props.onOpenConversations}
        >
          ☰
        </button>
        <h2>Chat</h2>
        <ModelSelector
          controller={props.settings}
          reliabilityWarning={
            reliabilityWarning(
              props.settings.settings.provider,
              props.settings.settings.provider.model,
            )?.message ?? null
          }
        />
        <button
          type="button"
          data-testid="temporary-toggle"
          className="temporary-toggle"
          aria-pressed={props.temporary}
          aria-label="Temporary chat (not saved)"
          title="Temporary chat — not saved to history"
          disabled={generating}
          onClick={props.onToggleTemporary}
        >
          {props.temporary ? "🕶 Temporary" : "🕶"}
        </button>
      </div>
      {props.temporary && (
        <p className="temporary-badge" data-testid="temporary-badge">
          Temporary chat — messages are not saved. Turn it off to discard.
        </p>
      )}
      <MessageList
        messages={props.messages}
        streamingText={props.streamingText}
        conversationId={props.conversationId}
        currentFailureId={currentFailureId}
        generating={generating}
        ratings={props.ratings}
        onSend={props.onSend}
        onRate={props.onRate}
        onOpenStage={props.onOpenStage}
        onExport={props.onExport}
        onShare={props.onShare}
      />
      {showFirstRunHint ? (
        <FirstRunHint
          providerName={provider.name}
          needsKey={needsKey}
          needsModel={needsModel}
          onOpenSettings={props.onOpenSettings}
        />
      ) : (
        props.messages.length <= 1 && !generating && <ExamplePrompts onSend={props.onSend} />
      )}
      {showErrorBox && props.error !== null && (
        <ChatError
          error={props.error}
          retryPrompt={null}
          generating={generating}
          onRetry={props.onSend}
        />
      )}
      <div className="chat-meta">
        <span data-testid="chat-status" aria-live="polite">
          {props.statusText}
        </span>
        <span data-testid="usage-total" title={usageTitle(total) ?? undefined}>
          {total.turns === 0 ? "No token usage yet" : `Session: ${formatUsage(total.usage)}`}
        </span>
      </div>
      <Composer
        conversationId={props.conversationId}
        generating={generating}
        startedAt={props.startedAt}
        temporary={props.temporary}
        onSend={props.onSend}
        onCancel={props.onCancel}
        onNewConversation={props.onNewConversation}
        onExport={props.onExport}
      />
    </section>
  );
}
