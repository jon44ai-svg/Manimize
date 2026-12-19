import { PANELS } from "./config";
import type { PanelId } from "./types";

export interface ChatToolbarProps {
  readonly activePanel: PanelId;
  onSelectPanel(panel: PanelId): void;
  onExportProject(): void;
  onImportProject(file: File): void;
}

/** Top toolbar: settings/inspector (desktop) + project export/import. */
export function ChatToolbar(props: ChatToolbarProps) {
  return (
    <div className="chat-toolbar">
      <button
        type="button"
        data-testid="settings-open"
        aria-pressed={props.activePanel === "settings"}
        onClick={() => props.onSelectPanel("settings")}
      >
        Settings
      </button>
      <button
        type="button"
        data-testid="inspector-open"
        aria-pressed={props.activePanel === "inspector"}
        onClick={() => props.onSelectPanel("inspector")}
      >
        Inspector
      </button>
      <span className="chat-toolbar-spacer" />
      <button type="button" data-testid="export-project" onClick={props.onExportProject}>
        Export
      </button>
      <label className="chat-import-label">
        Import
        <input
          type="file"
          data-testid="import-project"
          accept="application/json,.json"
          className="chat-import-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file !== undefined) props.onImportProject(file);
          }}
        />
      </label>
    </div>
  );
}

/** Phone bottom nav (Chat/Stage/Settings/Inspector). */
export function ChatBottomNav(props: {
  readonly activePanel: PanelId;
  onSelectPanel(panel: PanelId): void;
}) {
  return (
    <nav className="chat-bottom-nav" aria-label="Chat page panels">
      {PANELS.map((panel) => (
        <button
          key={panel.id}
          type="button"
          data-testid={`nav-${panel.id}`}
          aria-current={props.activePanel === panel.id ? "page" : undefined}
          className={props.activePanel === panel.id ? "chat-nav-active" : undefined}
          onClick={() => props.onSelectPanel(panel.id)}
        >
          {panel.label}
        </button>
      ))}
    </nav>
  );
}
