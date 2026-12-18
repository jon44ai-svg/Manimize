import { useState } from "react";
import { isTauri } from "../platform/index";
import { ChatPanel } from "./ChatPanel";
import { InspectorPanel } from "./InspectorPanel";
import { SceneStage } from "./SceneStage";
import { SettingsPanel } from "./SettingsPanel";
import { PANELS } from "./config";
import { useChatSession } from "./useChatSession";
import type { PanelId } from "./types";
import "./chat.css";

const PHONE_MAX_WIDTH_PX = 760;

function platformLabel(): string {
  // Assumed: isTauri is a boolean (a () => boolean is also handled).
  const candidate: unknown = isTauri;
  const tauri = typeof candidate === "function" ? candidate() === true : candidate === true;
  return tauri ? "Desktop app (Tauri) — keys in OS keychain" : "Web — keys stay in this browser";
}

/**
 * Chat page (stream D). Desktop: chat left, stage center, inspector/
 * settings right. Phone: one panel at a time with a bottom nav
 * (Chat/Stage/Settings/Inspector), auto-switching to the stage when a
 * new scene lands. The coordinator mounts this at /chat.
 */
export function ChatPage() {
  const session = useChatSession();
  const [activePanel, setActivePanel] = useState<PanelId>("chat");
  const provider = session.settings.settings.provider;

  // Phone: jump to the stage when a new scene lands.
  const [previousScene, setPreviousScene] = useState(session.scene);
  if (session.scene !== previousScene) {
    setPreviousScene(session.scene);
    if (typeof window !== "undefined" && window.innerWidth <= PHONE_MAX_WIDTH_PX) {
      setActivePanel("stage");
    }
  }

  return (
    <div className="chat-page" data-testid="chat-page" data-active-panel={activePanel}>
      <div className="chat-toolbar">
        <button
          type="button"
          data-testid="settings-open"
          aria-pressed={activePanel === "settings"}
          onClick={() => setActivePanel("settings")}
        >
          Settings
        </button>
        <button
          type="button"
          data-testid="inspector-open"
          aria-pressed={activePanel === "inspector"}
          onClick={() => setActivePanel("inspector")}
        >
          Inspector
        </button>
        <span className="chat-toolbar-spacer" />
        <button
          type="button"
          data-testid="export-project"
          onClick={() => void session.exportFile()}
        >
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
              if (file !== undefined) void session.importFile(file);
            }}
          />
        </label>
      </div>
      <div className="chat-layout">
        <div className="chat-slot chat-slot-chat">
          <ChatPanel
            messages={session.messages}
            phase={session.phase}
            statusText={session.statusText}
            streamingText={session.streamingText}
            error={session.error}
            usage={session.usage}
            providerLabel={`${provider.name} · ${provider.model.length > 0 ? provider.model : "no model"}`}
            onSend={(prompt) => void session.send(prompt)}
            onCancel={session.cancel}
          />
        </div>
        <div className="chat-slot chat-slot-stage">
          <SceneStage
            scene={session.scene}
            previewScene={session.previewScene}
            canUndo={session.canUndo}
            canRedo={session.canRedo}
            onUndo={session.undo}
            onRedo={session.redo}
          />
        </div>
        <div className="chat-slot chat-slot-side">
          <div className="chat-side-settings">
            <SettingsPanel controller={session.settings} platformLabel={platformLabel()} />
          </div>
          <div className="chat-side-inspector">
            <InspectorPanel
              scene={session.previewScene ?? session.scene}
              decisionLog={session.decisionLog}
              templateHint={session.templateHint}
            />
          </div>
        </div>
      </div>
      <nav className="chat-bottom-nav" aria-label="Chat page panels">
        {PANELS.map((panel) => (
          <button
            key={panel.id}
            type="button"
            data-testid={`nav-${panel.id}`}
            aria-current={activePanel === panel.id ? "page" : undefined}
            className={activePanel === panel.id ? "chat-nav-active" : undefined}
            onClick={() => setActivePanel(panel.id)}
          >
            {panel.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
