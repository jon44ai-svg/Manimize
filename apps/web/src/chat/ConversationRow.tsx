import { useState } from "react";
import type { ConversationSummary } from "./types";

export interface ConversationRowProps {
  readonly conversation: ConversationSummary;
  readonly title: string;
  readonly pinned: boolean;
  readonly current: boolean;
  readonly generating: boolean;
  readonly duplicateDisabled: boolean;
  onSelect(id: string): void;
  onDelete(id: string): void;
  onTogglePin(id: string): void;
  onRename(id: string, title: string): void;
  onDuplicate(id: string): void;
}

function updatedLabel(updatedAt: string): string {
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// One row + always-tappable ⋯ menu (pin/rename/duplicate/delete):
// Open WebUI's hover menu, minus hover-only.
export function ConversationRow(props: ConversationRowProps) {
  const { conversation, title } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(title);
  const disabled = props.generating;

  const closeMenu = (): void => setMenuOpen(false);
  const saveRename = (): void => {
    props.onRename(conversation.id, draft);
    setRenaming(false);
  };

  if (renaming) {
    return (
      <div className="conversation-row conversation-renaming">
        <input
          data-testid="conversation-rename-input"
          aria-label={`Rename conversation “${title}”`}
          value={draft}
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") saveRename();
            if (event.key === "Escape") setRenaming(false);
          }}
        />
        <button type="button" data-testid="conversation-rename-save" onClick={saveRename}>
          Save
        </button>
        <button type="button" onClick={() => setRenaming(false)}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className={`conversation-row${props.current ? " conversation-current" : ""}`}>
      <button
        type="button"
        data-testid="conversation-item"
        data-conversation-id={conversation.id}
        title={title}
        aria-current={props.current ? "true" : undefined}
        disabled={disabled}
        className="conversation-item"
        onClick={() => props.onSelect(conversation.id)}
      >
        <span className="conversation-title">
          {props.pinned ? "📌 " : ""}
          {title}
        </span>
        <span className="conversation-date">{updatedLabel(conversation.updatedAt)}</span>
      </button>
      <button
        type="button"
        data-testid="conversation-menu"
        aria-label={`Actions for conversation “${title}”`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        disabled={disabled}
        className="conversation-menu-button"
        onClick={() => setMenuOpen((open) => !open)}
      >
        ⋯
      </button>
      {menuOpen && (
        <div className="conversation-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            data-testid="conversation-pin"
            aria-pressed={props.pinned}
            onClick={() => {
              props.onTogglePin(conversation.id);
              closeMenu();
            }}
          >
            {props.pinned ? "Unpin" : "Pin"}
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="conversation-rename"
            onClick={() => {
              setDraft(title);
              setRenaming(true);
              closeMenu();
            }}
          >
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="conversation-duplicate"
            disabled={props.duplicateDisabled}
            title={props.duplicateDisabled ? "Unavailable in temporary chat" : undefined}
            onClick={() => {
              props.onDuplicate(conversation.id);
              closeMenu();
            }}
          >
            Duplicate
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="conversation-delete"
            className="conversation-delete"
            onClick={() => {
              closeMenu();
              if (window.confirm(`Delete “${title}”? This cannot be undone.`)) {
                props.onDelete(conversation.id);
              }
            }}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
