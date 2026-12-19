import { useEffect, useState } from "react";
import { GENERATION_LIMITS } from "@manimize/llm";
import { DRAFT_STORAGE_PREFIX, ELAPSED_TICK_MS } from "./config";

export interface ComposerProps {
  readonly conversationId: string;
  readonly generating: boolean;
  readonly startedAt: number | null;
  onSend(prompt: string): void;
  onCancel(): void;
}

function loadDraft(conversationId: string): string {
  try {
    return window.localStorage.getItem(DRAFT_STORAGE_PREFIX + conversationId) ?? "";
  } catch {
    return "";
  }
}

function saveDraft(conversationId: string, draft: string): void {
  try {
    if (draft.length === 0) window.localStorage.removeItem(DRAFT_STORAGE_PREFIX + conversationId);
    else window.localStorage.setItem(DRAFT_STORAGE_PREFIX + conversationId, draft);
  } catch {
    // Draft persistence is best-effort (private mode, quota).
  }
}

function useElapsedSeconds(generating: boolean, startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!generating) return;
    const timer = window.setInterval(() => setNow(Date.now()), ELAPSED_TICK_MS);
    return () => window.clearInterval(timer);
  }, [generating]);
  if (!generating || startedAt === null) return 0;
  return Math.max(0, (now - startedAt) / 1000);
}

/**
 * Prompt composer: Enter sends, Shift+Enter newlines, draft persists
 * per conversation in localStorage (prompt text only, never keys),
 * cancel + elapsed timer while generating.
 */
export function Composer(props: ComposerProps) {
  const [draft, setDraft] = useState(() => loadDraft(props.conversationId));
  const [draftConversation, setDraftConversation] = useState(props.conversationId);
  if (props.conversationId !== draftConversation) {
    setDraftConversation(props.conversationId);
    setDraft(loadDraft(props.conversationId));
  }
  const elapsed = useElapsedSeconds(props.generating, props.startedAt);

  const updateDraft = (next: string): void => {
    setDraft(next);
    saveDraft(props.conversationId, next);
  };
  const submit = (): void => {
    if (draft.trim().length === 0 || props.generating) return;
    props.onSend(draft);
    updateDraft("");
  };

  return (
    <form
      className="chat-composer"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="chat-input-label chat-sr-only" htmlFor="chat-input-field">
        Describe a scene, or ask for a change
      </label>
      <textarea
        id="chat-input-field"
        data-testid="chat-input"
        value={draft}
        rows={2}
        maxLength={GENERATION_LIMITS.maxPromptChars}
        placeholder="Describe a scene, or ask for a change…"
        onChange={(event) => updateDraft(event.target.value)}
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
          disabled={props.generating || draft.trim().length === 0}
        >
          {props.generating ? `Building… ${elapsed.toFixed(1)}s` : "Send"}
        </button>
        <button
          type="button"
          data-testid="composer-cancel"
          className="chat-cancel"
          disabled={!props.generating}
          onClick={props.onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
