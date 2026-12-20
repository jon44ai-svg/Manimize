import { useEffect, useRef, useState } from "react";
import { NEAR_BOTTOM_PX } from "./config";
import { MessageItem } from "./MessageItem";
import type { MessageRating } from "./conversationMeta";
import type { ChatMessageView } from "./types";

export interface MessageListProps {
  readonly messages: readonly ChatMessageView[];
  readonly streamingText: string;
  readonly conversationId: string;
  /** Latest failed turn message id (generation-error testid), or null. */
  readonly currentFailureId: string | null;
  readonly generating: boolean;
  readonly ratings: Readonly<Record<string, MessageRating>>;
  onSend(prompt: string): void;
  onRate(messageId: string, rating: MessageRating): void;
  onOpenStage(): void;
  onExport(): void;
  onShare(): void;
}

/** Preceding user prompt for each message index (assistant retry target). */
function retryPrompts(messages: readonly ChatMessageView[]): readonly (string | null)[] {
  const prompts: (string | null)[] = [];
  let lastUser: string | null = null;
  for (const message of messages) {
    prompts.push(message.role === "assistant" ? lastUser : null);
    if (message.role === "user") lastUser = message.text;
  }
  return prompts;
}

/**
 * Message scroll area with auto-scroll pinning: sticks to the bottom
 * only while the reader is already near it; scrolled-up readers get a
 * jump-to-latest button instead of being yanked down.
 */
export function MessageList(props: MessageListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);

  const scrollKey = props.messages.length + props.streamingText.length;
  useEffect(() => {
    const list = listRef.current;
    if (list !== null && pinned && scrollKey >= 0) list.scrollTop = list.scrollHeight;
  }, [scrollKey, pinned]);

  // Returning from the stage tab (display:none) resets scrollTop;
  // re-pin to the latest message when the list becomes visible again.
  const pinnedRef = useRef(pinned);
  useEffect(() => {
    pinnedRef.current = pinned;
  });
  useEffect(() => {
    const list = listRef.current;
    if (list === null) return;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current && list.clientHeight > 0) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  // Switching conversations lands at the latest message.
  const [seenConversation, setSeenConversation] = useState(props.conversationId);
  if (props.conversationId !== seenConversation) {
    setSeenConversation(props.conversationId);
    setPinned(true);
  }

  const prompts = retryPrompts(props.messages);
  const lastAssistantId =
    [...props.messages].reverse().find((message) => message.role === "assistant")?.id ?? null;
  return (
    <div className="chat-messages-wrap">
      <div
        className="chat-messages"
        data-testid="chat-messages"
        ref={listRef}
        onScroll={(event) => {
          const list = event.currentTarget;
          setPinned(list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM_PX);
        }}
      >
        {props.messages.map((message, index) => (
          <MessageItem
            key={message.id}
            message={message}
            retryPrompt={prompts[index] ?? null}
            isCurrentFailure={message.id === props.currentFailureId}
            generating={props.generating}
            isLastAssistant={message.id === lastAssistantId}
            rating={props.ratings[message.id] ?? null}
            onSend={props.onSend}
            onRate={props.onRate}
            onOpenStage={props.onOpenStage}
            onExport={props.onExport}
            onShare={props.onShare}
          />
        ))}
        {props.streamingText.length > 0 && (
          <article className="chat-message chat-message-assistant chat-message-streaming">
            <span className="chat-message-role">Manimize · writing…</span>
            <p data-testid="streaming-text">{props.streamingText}</p>
          </article>
        )}
      </div>
      {!pinned && (
        <button
          type="button"
          data-testid="jump-to-latest"
          className="jump-to-latest"
          onClick={() => {
            const list = listRef.current;
            if (list !== null) list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
            setPinned(true);
          }}
        >
          ↓ Latest
        </button>
      )}
    </div>
  );
}
