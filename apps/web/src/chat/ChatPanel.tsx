import { useEffect, useRef, useState } from "react";
import { GENERATION_LIMITS } from "@manimize/llm";
import type { ChatMessageView, GenerationErrorView, GenerationPhase, UsageView } from "./types";

const EXAMPLE_PROMPTS: readonly string[] = [
  "Plot sin(x) with an amplitude slider",
  "Animate a pendulum and show its energy",
  "Visualize binary search on a sorted array",
];

export interface ChatPanelProps {
  readonly messages: readonly ChatMessageView[];
  readonly phase: GenerationPhase;
  readonly statusText: string;
  readonly streamingText: string;
  readonly error: GenerationErrorView | null;
  readonly usage: UsageView | null;
  readonly providerLabel: string;
  onSend(prompt: string): void;
  onCancel(): void;
}

function usageLabel(usage: UsageView | null): string {
  if (usage === null) return "No token usage yet";
  const input = usage.inputTokens === null ? "?" : String(usage.inputTokens);
  const output = usage.outputTokens === null ? "?" : String(usage.outputTokens);
  return `Tokens: ${input} in · ${output} out`;
}

export function ChatPanel(props: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const generating = props.phase === "generating";

  const scrollKey =
    props.messages.length + props.streamingText.length + (props.error === null ? 0 : 1);
  useEffect(() => {
    const list = listRef.current;
    if (list !== null && scrollKey >= 0) list.scrollTop = list.scrollHeight;
  }, [scrollKey]);

  const submit = () => {
    if (draft.trim().length === 0 || generating) return;
    props.onSend(draft);
    setDraft("");
  };

  // A failed turn leaves the user prompt as the last message (the error
  // itself renders below, not as a message), so that prompt is the one
  // Retry re-sends. Errors not tied to a prompt (e.g. a bad import file
  // after a successful turn) get no Retry button.
  const lastMessage = props.messages[props.messages.length - 1];
  const retryPrompt =
    props.error !== null && lastMessage !== undefined && lastMessage.role === "user"
      ? lastMessage.text
      : null;

  return (
    <section className="chat-panel" aria-label="Chat">
      <div className="chat-panel-head">
        <h2>Chat</h2>
        <span className="chat-provider-label">{props.providerLabel}</span>
      </div>
      <div className="chat-messages" data-testid="chat-messages" ref={listRef}>
        {props.messages.map((message) => (
          <article key={message.id} className={`chat-message chat-message-${message.role}`}>
            <span className="chat-message-role">
              {message.role === "user" ? "You" : "Manimize"}
            </span>
            <p>{message.text}</p>
          </article>
        ))}
        {props.streamingText.length > 0 && (
          <article className="chat-message chat-message-assistant chat-message-streaming">
            <span className="chat-message-role">Manimize · writing…</span>
            <p data-testid="streaming-text">{props.streamingText}</p>
          </article>
        )}
      </div>
      {props.messages.length <= 1 && !generating && (
        <div className="chat-examples">
          {EXAMPLE_PROMPTS.map((example) => (
            <button
              key={example}
              type="button"
              className="chat-example"
              onClick={() => setDraft(example)}
            >
              {example}
            </button>
          ))}
        </div>
      )}
      {props.error !== null && (
        <div className="chat-error" data-testid="generation-error" role="alert">
          <p>{props.error.message}</p>
          {props.error.rawText !== null && (
            <details>
              <summary>Raw model output</summary>
              <pre>{props.error.rawText}</pre>
            </details>
          )}
          {retryPrompt !== null && (
            <button
              type="button"
              data-testid="chat-retry"
              className="chat-retry"
              disabled={generating}
              onClick={() => props.onSend(retryPrompt)}
            >
              Retry
            </button>
          )}
        </div>
      )}
      <div className="chat-meta">
        <span data-testid="chat-status" aria-live="polite">
          {props.statusText}
        </span>
        <span data-testid="usage">{usageLabel(props.usage)}</span>
      </div>
      <form
        className="chat-composer"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className="chat-input-label" htmlFor="chat-input-field">
          Describe a scene, or ask for a change
        </label>
        <textarea
          id="chat-input-field"
          data-testid="chat-input"
          value={draft}
          rows={3}
          maxLength={GENERATION_LIMITS.maxPromptChars}
          placeholder="e.g. Show the derivative of x² as a moving tangent line…"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
        />
        <div className="chat-composer-actions">
          <button
            type="submit"
            data-testid="chat-send"
            className="chat-send"
            disabled={generating || draft.trim().length === 0}
          >
            {generating ? "Building…" : "Send"}
          </button>
          <button
            type="button"
            data-testid="chat-cancel"
            className="chat-cancel"
            disabled={!generating}
            onClick={props.onCancel}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
