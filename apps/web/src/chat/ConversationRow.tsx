import { useState } from "react";
import { ConfirmDialog } from "../ui/controls";
import { ConversationMenu } from "./ConversationMenu";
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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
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
        <ConversationMenu
          pinned={props.pinned}
          duplicateDisabled={props.duplicateDisabled}
          onPin={() => {
            props.onTogglePin(conversation.id);
            closeMenu();
          }}
          onRename={() => {
            setDraft(title);
            setRenaming(true);
            closeMenu();
          }}
          onDuplicate={() => {
            props.onDuplicate(conversation.id);
            closeMenu();
          }}
          onDeleteRequest={() => {
            closeMenu();
            setConfirmingDelete(true);
          }}
        />
      )}
      {confirmingDelete && (
        <ConfirmDialog
          message={`Delete “${title}”? This cannot be undone.`}
          confirmLabel="Delete"
          testId="conversation-delete-confirm"
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => {
            setConfirmingDelete(false);
            props.onDelete(conversation.id);
          }}
        />
      )}
    </div>
  );
}
