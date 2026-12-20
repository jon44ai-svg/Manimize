import { useState } from "react";
import { MarkdownText } from "./MarkdownText";
import { MessageActions } from "./MessageActions";
import { PythonCodeCard } from "./PythonCodeCard";
import { SceneCard } from "./SceneCard";
import { TurnStatusCard } from "./TurnStatusCard";
import { formatUsage, USAGE_OMITTED_TITLE } from "./usage";
import type { MessageRating } from "./conversationMeta";
import type { ChatMessageView } from "./types";

export interface MessageItemProps {
  readonly message: ChatMessageView;
  /** Preceding user prompt an assistant retry re-sends; null if none. */
  readonly retryPrompt: string | null;
  /** Latest failed turn: carries generation-error/chat-retry testids. */
  readonly isCurrentFailure: boolean;
  readonly generating: boolean;
  readonly isLastAssistant: boolean;
  readonly rating: MessageRating | null;
  onSend(prompt: string): void;
  onRate(messageId: string, rating: MessageRating): void;
  onOpenStage(): void;
  onExport(): void;
  onShare(): void;
}

/**
 * One chat message: markdown+KaTeX body for assistant text, inline
 * scene card, collapsed turn status, usage footer, and always-visible
 * actions (copy / retry / edit-and-resend) — nothing hover-only.
 */
export function MessageItem(props: MessageItemProps) {
  const { message } = props;
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.text);
  const failed = message.turn?.outcome === "failed";

  return (
    <article
      className={`chat-message chat-message-${message.role}${failed ? " chat-message-failed" : ""}`}
      data-testid={props.isCurrentFailure ? "generation-error" : undefined}
      role={props.isCurrentFailure ? "alert" : undefined}
    >
      <span className="chat-message-role">{message.role === "user" ? "You" : "Manimize"}</span>
      {editing ? (
        <div className="message-edit-box">
          <textarea
            data-testid="message-edit-input"
            aria-label="Edit prompt"
            value={editDraft}
            rows={3}
            onChange={(event) => setEditDraft(event.target.value)}
          />
          <div className="message-actions">
            <button
              type="button"
              data-testid="message-edit-send"
              disabled={props.generating || editDraft.trim().length === 0}
              onClick={() => {
                setEditing(false);
                props.onSend(editDraft);
              }}
            >
              Resend
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel edit
            </button>
          </div>
        </div>
      ) : message.role === "assistant" ? (
        <MarkdownText text={message.text} />
      ) : (
        <p>{message.text}</p>
      )}
      {message.scene !== null && (
        <SceneCard
          scene={message.scene}
          onOpenStage={props.onOpenStage}
          onExport={props.onExport}
          onShare={props.onShare}
        />
      )}
      {message.python !== null && <PythonCodeCard python={message.python} />}
      {message.turn !== null && <TurnStatusCard turn={message.turn} />}
      {message.usage !== null && (
        <p
          className="message-usage"
          data-testid="message-usage"
          title={
            message.usage.inputTokens === null && message.usage.outputTokens === null
              ? USAGE_OMITTED_TITLE
              : undefined
          }
        >
          Tokens: {formatUsage(message.usage)}
        </p>
      )}
      {!editing && (
        <MessageActions
          message={message}
          retryPrompt={props.retryPrompt}
          isCurrentFailure={props.isCurrentFailure}
          generating={props.generating}
          isLastAssistant={props.isLastAssistant}
          rating={props.rating}
          onSend={props.onSend}
          onRate={props.onRate}
          onEdit={() => {
            setEditDraft(message.text);
            setEditing(true);
          }}
        />
      )}
    </article>
  );
}
