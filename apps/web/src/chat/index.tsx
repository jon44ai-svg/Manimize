import { useState } from "react";
import { detectPlatformKind, platformKindLabel } from "../platform/detect";
import { ChatBottomNav, ChatToolbar } from "./ChatChrome";
import { ChatPanel } from "./ChatPanel";
import { ConversationList } from "./ConversationList";
import { InspectorPanel } from "./InspectorPanel";
import { SceneStage } from "./SceneStage";
import { SettingsPanel } from "./SettingsPanel";
import { decisionModeLabel } from "./settings-ui/decisionState";
import { useChatExtras } from "./useChatExtras";
import { useChatSession } from "./useChatSession";
import { useVisualViewportHeight } from "./useVisualViewportHeight";
import type { PanelId } from "./types";
import "./chat.css";
import "./chat-ui.css";
import "./mobile.css";

const PHONE_MAX_WIDTH_PX = 760;

function platformLabel(): string {
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return platformKindLabel(detectPlatformKind(window, userAgent));
}

/**
 * Chat page. Desktop: conversation sidebar, chat, stage center,
 * inspector/settings right. Tablet/phone: conversations become a
 * drawer; phone shows one panel at a time with a bottom nav
 * (Chat/Stage/Settings/Inspector), auto-switching to the stage when a
 * new scene lands. The coordinator mounts this at /chat.
 */
export function ChatPage() {
  useVisualViewportHeight();
  const session = useChatSession();
  const [activePanel, setActivePanel] = useState<PanelId>("chat");
  const [conversationsOpen, setConversationsOpen] = useState(false);
  const extras = useChatExtras(session, conversationsOpen);

  // Phone: jump to the stage when a generation lands a new scene —
  // not on conversation switch/new chat/import scene resets.
  const [previousScene, setPreviousScene] = useState(session.scene);
  const [previousPhase, setPreviousPhase] = useState(session.phase);
  if (session.phase !== previousPhase) setPreviousPhase(session.phase);
  if (session.scene !== previousScene) {
    setPreviousScene(session.scene);
    const fromGeneration = session.phase === "generating" || previousPhase === "generating";
    if (
      fromGeneration &&
      typeof window !== "undefined" &&
      window.innerWidth <= PHONE_MAX_WIDTH_PX
    ) {
      setActivePanel("stage");
    }
  }

  const openStage = (): void => {
    setActivePanel("stage");
    // Desktop: stage is already visible; bring it into view.
    window.requestAnimationFrame(() => {
      document
        .querySelector('[data-testid="scene-stage"]')
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  };
  // Scene-card Export/Share reuse the stage's ExportShareControls
  // (mounting a second copy would duplicate export-open/share-open).
  const openStageControl = (testId: string): void => {
    openStage();
    window.setTimeout(() => {
      document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.click();
    }, 50);
  };

  return (
    <div className="chat-page" data-testid="chat-page" data-active-panel={activePanel}>
      <ChatToolbar activePanel={activePanel} onSelectPanel={setActivePanel} />
      <div className="chat-layout">
        <ConversationList
          conversations={session.conversations}
          currentId={session.currentConversationId}
          meta={extras.meta}
          messageTextById={extras.messageTextById}
          temporary={extras.temporary}
          generating={session.phase === "generating"}
          open={conversationsOpen}
          onClose={() => setConversationsOpen(false)}
          onNew={extras.newConversation}
          onSelect={extras.selectConversation}
          onDelete={extras.deleteConversation}
          onTogglePin={extras.togglePin}
          onRename={extras.rename}
          onDuplicate={extras.duplicateConversation}
          onExportProject={() => void session.exportFile()}
          onImportProject={(file) => void session.importFile(file)}
        />
        <div className="chat-slot chat-slot-chat">
          <ChatPanel
            messages={session.messages}
            phase={session.phase}
            statusText={session.statusText}
            streamingText={session.streamingText}
            error={session.error}
            usage={session.usage}
            startedAt={session.startedAt}
            settings={session.settings}
            conversationId={session.currentConversationId}
            temporary={extras.temporary}
            ratings={extras.ratings}
            onSend={(prompt) => void session.send(prompt)}
            onRate={extras.rate}
            onToggleTemporary={extras.toggleTemporary}
            onNewConversation={extras.newConversation}
            onCancel={session.cancel}
            onOpenConversations={() => setConversationsOpen(true)}
            onOpenStage={openStage}
            onExport={() => openStageControl("export-open")}
            onShare={() => openStageControl("share-open")}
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
            onSceneChange={session.replaceScene}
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
              providerLabel={`${session.settings.settings.provider.name} · ${session.settings.settings.provider.model}`}
              usage={session.usage}
              decisionModeLabel={decisionModeLabel(session.settings.settings)}
            />
          </div>
        </div>
      </div>
      <ChatBottomNav activePanel={activePanel} onSelectPanel={setActivePanel} />
    </div>
  );
}
