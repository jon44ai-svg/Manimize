import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ExportImportButtons } from "./ChatChrome";
import { metaFor, type ConversationMetaMap } from "./conversationMeta";
import { displayTitle, searchConversations, sortConversations } from "./conversationSearch";
import { ConversationRow } from "./ConversationRow";
import type { ConversationSummary } from "./types";

export interface ConversationListProps {
  readonly conversations: readonly ConversationSummary[];
  readonly currentId: string;
  readonly meta: ConversationMetaMap;
  /** Joined message text per conversation id, for search. */
  readonly messageTextById: ReadonlyMap<string, string>;
  /** Temporary chat is active: current row hidden, duplicate blocked. */
  readonly temporary: boolean;
  /** Switching mid-generation would strand the turn; disable until idle. */
  readonly generating: boolean;
  /** Drawer open state (mobile/tablet); desktop sidebar ignores it. */
  readonly open: boolean;
  onClose(): void;
  onNew(): void;
  onSelect(id: string): void;
  onDelete(id: string): void;
  onTogglePin(id: string): void;
  onRename(id: string, title: string): void;
  onDuplicate(id: string): void;
  onExportProject(): void;
  onImportProject(file: File): void;
}

/**
 * Conversation sidebar (desktop) / drawer (mobile+tablet): search,
 * pinned-first list with per-row menu, project export/import and site
 * links in the footer — the phone's only chrome beyond the chat bar.
 */
export function ConversationList(props: ConversationListProps) {
  const [query, setQuery] = useState("");
  const visible = props.temporary
    ? props.conversations.filter((entry) => entry.id !== props.currentId)
    : props.conversations;
  const shown = searchConversations(
    sortConversations(visible, props.meta),
    props.meta,
    query,
    props.messageTextById,
  );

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
        <input
          type="search"
          data-testid="conversation-search"
          className="conversation-search"
          aria-label="Search chats by title or message text"
          placeholder="Search chats…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {props.temporary && (
          <p className="temporary-badge" data-testid="temporary-drawer-badge">
            Temporary chat — not saved to history
          </p>
        )}
        <div className="conversation-list" data-testid="conversation-list">
          {shown.map((conversation) => (
            <ConversationRow
              key={conversation.id}
              conversation={conversation}
              title={displayTitle(conversation, props.meta)}
              pinned={metaFor(props.meta, conversation.id).pinned}
              current={conversation.id === props.currentId}
              generating={props.generating}
              duplicateDisabled={props.temporary}
              onSelect={(id) => {
                props.onSelect(id);
                props.onClose();
              }}
              onDelete={props.onDelete}
              onTogglePin={props.onTogglePin}
              onRename={props.onRename}
              onDuplicate={(id) => {
                props.onDuplicate(id);
                props.onClose();
              }}
            />
          ))}
          {shown.length === 0 && <p className="conversation-empty">No chats match “{query}”.</p>}
          {shown.length === 1 && query.length === 0 && (
            <p className="conversation-empty-hint">
              Chats you start will appear here. Export or import a project below.
            </p>
          )}
        </div>
        <footer className="conversation-footer">
          <ExportImportButtons
            onExportProject={props.onExportProject}
            onImportProject={props.onImportProject}
          />
          <nav className="conversation-site-nav" aria-label="Site">
            <Link to="/">Gallery</Link> · <Link to="/papers">Paper POCs</Link> ·{" "}
            <Link to="/concepts">Concepts</Link>
          </nav>
        </footer>
      </aside>
    </>
  );
}
