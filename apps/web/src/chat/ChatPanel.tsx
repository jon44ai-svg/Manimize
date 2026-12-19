import { ChatError } from "./ChatError";
import { Composer } from "./Composer";
import { ExamplePrompts } from "./ExamplePrompts";
import { MessageList } from "./MessageList";
import { ModelSelector } from "./ModelSelector";
import { formatUsage, sumMessageUsage, usageTitle } from "./usage";
import type { SettingsController } from "./controllerTypes";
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
  onSend(prompt: string): void;
  onCancel(): void;
  onOpenConversations(): void;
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
        <ModelSelector controller={props.settings} />
      </div>
      <MessageList
        messages={props.messages}
        streamingText={props.streamingText}
        conversationId={props.conversationId}
        currentFailureId={currentFailureId}
        generating={generating}
        onSend={props.onSend}
        onOpenStage={props.onOpenStage}
        onExport={props.onExport}
        onShare={props.onShare}
      />
      {props.messages.length <= 1 && !generating && <ExamplePrompts onSend={props.onSend} />}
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
        onSend={props.onSend}
        onCancel={props.onCancel}
      />
    </section>
  );
}
