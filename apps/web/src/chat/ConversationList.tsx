import type { ConversationSummary } from "./types";

export interface ConversationListProps {
  readonly conversations: readonly ConversationSummary[];
  readonly currentId: string;
  /** Switching mid-generation would strand the turn; disable until idle. */
  readonly generating: boolean;
  /** Drawer open state (mobile/tablet); desktop sidebar ignores it. */
  readonly open: boolean;
  onClose(): void;
  onNew(): void;
  onSelect(id: string): void;
  onDelete(id: string): void;
}

function updatedLabel(updatedAt: string): string {
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Conversation sidebar (desktop) / drawer (mobile+tablet): new chat on
 * top, most-recent-first list, current highlighted, per-item delete.
 * Pattern after Open WebUI's sidebar chat list, minus folders/search.
 */
export function ConversationList(props: ConversationListProps) {
  return (
    <>
      {props.open && (
        <button
          type="button"
          className="conversation-backdrop"
          aria-label="Close conversation list"
          onClick={props.onClose}
        />
      )}
      <aside
        className={`conversation-list-panel${props.open ? " conversation-open" : ""}`}
        aria-label="Conversations"
      >
        <div className="conversation-list-head">
          <h2>Chats</h2>
          <button
            type="button"
            data-testid="conversation-new"
            disabled={props.generating}
            onClick={() => {
              props.onNew();
              props.onClose();
            }}
          >
            + New chat
          </button>
        </div>
        <div className="conversation-list" data-testid="conversation-list">
          {props.conversations.map((conversation) => {
            const current = conversation.id === props.currentId;
            return (
              <div
                key={conversation.id}
                className={`conversation-row${current ? " conversation-current" : ""}`}
              >
                <button
                  type="button"
                  data-testid="conversation-item"
                  data-conversation-id={conversation.id}
                  title={conversation.title}
                  aria-current={current ? "true" : undefined}
                  disabled={props.generating}
                  className="conversation-item"
                  onClick={() => {
                    props.onSelect(conversation.id);
                    props.onClose();
                  }}
                >
                  <span className="conversation-title">{conversation.title}</span>
                  <span className="conversation-date">{updatedLabel(conversation.updatedAt)}</span>
                </button>
                <button
                  type="button"
                  data-testid="conversation-delete"
                  aria-label={`Delete conversation “${conversation.title}”`}
                  disabled={props.generating}
                  className="conversation-delete"
                  onClick={() => {
                    if (window.confirm(`Delete “${conversation.title}”? This cannot be undone.`)) {
                      props.onDelete(conversation.id);
                    }
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}
