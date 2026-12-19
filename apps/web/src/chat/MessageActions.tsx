import { useEffect, useRef, useState } from "react";
import { COPIED_FEEDBACK_MS } from "./config";
import type { ChatMessageView } from "./types";

export interface MessageActionsProps {
  readonly message: ChatMessageView;
  readonly retryPrompt: string | null;
  /** Latest failed turn: retry carries the chat-retry testid. */
  readonly isCurrentFailure: boolean;
  readonly generating: boolean;
  onSend(prompt: string): void;
  onEdit(): void;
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

/** Always-visible message actions (nothing hover-only): copy/retry/edit. */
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
          data-testid={props.isCurrentFailure ? "chat-retry" : "message-retry"}
          disabled={props.generating}
          onClick={() => {
            if (props.retryPrompt !== null) props.onSend(props.retryPrompt);
          }}
        >
          Retry
        </button>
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
