import { useEffect, useRef, useState } from "react";
import { COPIED_FEEDBACK_MS } from "./config";
import type { MessageRating } from "./conversationMeta";
import type { ChatMessageView } from "./types";

export interface MessageActionsProps {
  readonly message: ChatMessageView;
  readonly retryPrompt: string | null;
  /** Latest failed turn: retry carries the chat-retry testid. */
  readonly isCurrentFailure: boolean;
  readonly generating: boolean;
  /** Last assistant reply: offers Regenerate instead of plain Retry. */
  readonly isLastAssistant: boolean;
  readonly rating: MessageRating | null;
  onSend(prompt: string): void;
  onEdit(): void;
  onRate(messageId: string, rating: MessageRating): void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    area.remove();
    return copied;
  }
}

/** Always-visible actions: copy, regenerate/retry, edit, thumbs rating. */
export function MessageActions(props: MessageActionsProps) {
  const { message } = props;
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  const onCopy = (): void => {
    void copyText(message.text).then((ok) => {
      if (!ok) return;
      setCopied(true);
      copiedTimer.current = window.setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    });
  };

  return (
    <div className="message-actions">
      <button type="button" data-testid="message-copy" onClick={onCopy}>
        {copied ? "Copied" : "Copy"}
      </button>
      {message.role === "assistant" && props.retryPrompt !== null && (
        <button
          type="button"
          data-testid={
            props.isCurrentFailure
              ? "chat-retry"
              : props.isLastAssistant
                ? "message-regenerate"
                : "message-retry"
          }
          disabled={props.generating}
          onClick={() => {
            if (props.retryPrompt !== null) props.onSend(props.retryPrompt);
          }}
        >
          {props.isLastAssistant && !props.isCurrentFailure ? "↻ Regenerate" : "Retry"}
        </button>
      )}
      {message.role === "assistant" && (
        <>
          <button
            type="button"
            data-testid="message-rate-up"
            aria-label="Rate reply helpful"
            aria-pressed={props.rating === "up"}
            className={props.rating === "up" ? "message-rated" : undefined}
            onClick={() => props.onRate(message.id, "up")}
          >
            👍
          </button>
          <button
            type="button"
            data-testid="message-rate-down"
            aria-label="Rate reply unhelpful"
            aria-pressed={props.rating === "down"}
            className={props.rating === "down" ? "message-rated" : undefined}
            onClick={() => props.onRate(message.id, "down")}
          >
            👎
          </button>
        </>
      )}
      {message.role === "user" && (
        <button
          type="button"
          data-testid="message-edit"
          disabled={props.generating}
          onClick={props.onEdit}
        >
          Edit
        </button>
      )}
    </div>
  );
}
