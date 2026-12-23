export interface ConversationMenuProps {
  readonly pinned: boolean;
  readonly duplicateDisabled: boolean;
  onPin(): void;
  onRename(): void;
  onDuplicate(): void;
  onDeleteRequest(): void;
}

/** Always-tappable ⋯ menu items (pin/rename/duplicate/delete). */
export function ConversationMenu(props: ConversationMenuProps) {
  return (
    <div className="conversation-menu" role="menu">
      <button
        type="button"
        role="menuitem"
        data-testid="conversation-pin"
        aria-pressed={props.pinned}
        onClick={props.onPin}
      >
        {props.pinned ? "Unpin" : "Pin"}
      </button>
      <button
        type="button"
        role="menuitem"
        data-testid="conversation-rename"
        onClick={props.onRename}
      >
        Rename
      </button>
      <button
        type="button"
        role="menuitem"
        data-testid="conversation-duplicate"
        disabled={props.duplicateDisabled}
        title={props.duplicateDisabled ? "Unavailable in temporary chat" : undefined}
        onClick={props.onDuplicate}
      >
        Duplicate
      </button>
      <button
        type="button"
        role="menuitem"
        data-testid="conversation-delete"
        className="conversation-delete"
        onClick={props.onDeleteRequest}
      >
        Delete
      </button>
    </div>
  );
}
