import { PANELS } from "./config";
import type { PanelId } from "./types";

export interface ChatToolbarProps {
  readonly activePanel: PanelId;
  onSelectPanel(panel: PanelId): void;
}

/**
 * Desktop top toolbar: settings/inspector only. Project export/import
 * lives in the conversation drawer/sidebar (ExportImportButtons) so
 * phones get one compact bar instead of stacked chrome; the toolbar
 * itself is hidden on phones (bottom nav covers these panels).
 */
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
    </div>
  );
}

/** Project export/import, rendered once inside the conversation list. */
export function ExportImportButtons(props: {
  onExportProject(): void;
  onImportProject(file: File): void;
}) {
  return (
    <div className="conversation-transfer">
      <button type="button" data-testid="export-project" onClick={props.onExportProject}>
        Export project
      </button>
      <label className="chat-import-label">
        Import project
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
