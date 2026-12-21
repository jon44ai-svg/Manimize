import { useEffect, useState } from "react";
import { GENERATION_LIMITS } from "@manimize/llm";
import { DRAFT_STORAGE_PREFIX, ELAPSED_TICK_MS } from "./config";
import { parseSlashCommand, slashHintsFor } from "./slashCommands";
import { MicButton } from "../platform/speechMicButton";
import { SlashHelp, SlashHints } from "./SlashHints";

export interface ComposerProps {
  readonly conversationId: string;
  readonly generating: boolean;
  readonly startedAt: number | null;
  /** Temporary chat: drafts are never written to localStorage. */
  readonly temporary: boolean;
  onSend(prompt: string): void;
  onCancel(): void;
  onNewConversation(): void;
  onExport(): void;
}

function loadDraft(conversationId: string, temporary: boolean): string {
  if (temporary) return "";
  try {
    return window.localStorage.getItem(DRAFT_STORAGE_PREFIX + conversationId) ?? "";
  } catch {
    return "";
  }
}

function saveDraft(conversationId: string, draft: string, temporary: boolean): void {
  if (temporary) return;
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
 * per conversation (never in temporary chat), slash commands
 * (/explain /python /export /new /help), and one clear primary action
 * at a time — accent Send when ready, danger Cancel while generating.
 */
export function Composer(props: ComposerProps) {
  const [draft, setDraft] = useState(() => loadDraft(props.conversationId, props.temporary));
  const [draftConversation, setDraftConversation] = useState(props.conversationId);
  const [helpOpen, setHelpOpen] = useState(false);
  if (props.conversationId !== draftConversation) {
    setDraftConversation(props.conversationId);
    setDraft(loadDraft(props.conversationId, props.temporary));
    setHelpOpen(false);
  }
  const elapsed = useElapsedSeconds(props.generating, props.startedAt);
  const hints = slashHintsFor(draft);

  const updateDraft = (next: string): void => {
    setDraft(next);
    saveDraft(props.conversationId, next, props.temporary);
  };
  const submit = (): void => {
    if (draft.trim().length === 0 || props.generating) return;
    const action = parseSlashCommand(draft);
    switch (action.kind) {
      case "send":
        props.onSend(action.prompt);
        updateDraft("");
        break;
      case "new":
        updateDraft("");
        props.onNewConversation();
        break;
      case "export":
        updateDraft("");
        props.onExport();
        break;
      case "help":
        updateDraft("");
        setHelpOpen(true);
        break;
      case "insert":
        updateDraft(action.text);
        break;
    }
  };

  return (
    <form
      className="chat-composer"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {helpOpen && <SlashHelp onClose={() => setHelpOpen(false)} />}
      {!helpOpen && <SlashHints hints={hints} onPick={(name) => updateDraft(`/${name} `)} />}
      <label className="chat-input-label chat-sr-only" htmlFor="chat-input-field">
        Describe a scene, or ask for a change
      </label>
      <textarea
        id="chat-input-field"
        data-testid="chat-input"
        value={draft}
        rows={2}
        maxLength={GENERATION_LIMITS.maxPromptChars}
        placeholder="Describe a scene, or ask for a change… (/help for commands)"
        onChange={(event) => updateDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <div className="chat-composer-actions">
        <MicButton draft={draft} onDraftChange={updateDraft} />
        <button
          type="submit"
          data-testid="chat-send"
          className="chat-send"
          disabled={props.generating || draft.trim().length === 0}
        >
          {props.generating ? `Building… ${elapsed.toFixed(1)}s` : "Send"}
        </button>
        {props.generating && (
          <button
            type="button"
            data-testid="composer-cancel"
            className="chat-cancel"
            onClick={props.onCancel}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
