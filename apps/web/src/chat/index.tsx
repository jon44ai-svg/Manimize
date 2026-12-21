import { useState } from "react";
import { platformLabel } from "../platform/index";
import { ChatBottomNav, ChatToolbar } from "./ChatChrome";
import { ChatPanel } from "./ChatPanel";
import { ConversationList } from "./ConversationList";
import { StageSlot } from "../artifact-ui/StageSlot";
import {
  fromUiArtifact,
  sampleArtifact,
  sampleArtifactRequested,
  toUiArtifact,
} from "../artifact-ui/artifactAdapter";
import { InspectorPanel } from "./InspectorPanel";
import { SettingsPanel } from "./SettingsPanel";
import { StageFullscreenSlot } from "./StageFullscreen";
import { createStageOpener } from "./stageOpener";
import { decisionModeLabel } from "./settings-ui/decisionState";
import { useChatExtras } from "./useChatExtras";
import { useChatSession } from "./useChatSession";
import { useVisualViewportHeight } from "./useVisualViewportHeight";
import type { PanelId } from "./types";
import "./chat.css";
import "./chat-ui.css";
import "./mobile.css";
import "./landscape.css";
const PHONE_MAX_WIDTH_PX = 760;
/**
 * Chat page (/chat): sidebar/chat/stage/inspector on desktop; portrait
 * phone one panel + bottom nav; landscape phone split chat|stage with
 * a side rail (landscape.css).
 */
export function ChatPage() {
  useVisualViewportHeight();
  const session = useChatSession();
  const [activePanel, setActivePanel] = useState<PanelId>("chat");
  const [conversationsOpen, setConversationsOpen] = useState(false);
  const extras = useChatExtras(session, conversationsOpen);
  const [sampleSeeded, setSampleSeeded] = useState(false);
  if (!sampleSeeded && sampleArtifactRequested()) {
    setSampleSeeded(true);
    session.replaceArtifact(fromUiArtifact(sampleArtifact()));
  }
  const uiArtifact = toUiArtifact(session.artifact);
  const lastUserMessage = [...session.messages].reverse().find((m) => m.role === "user");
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
  const { openStage, openStageControl } = createStageOpener(setActivePanel);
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
            onOpenSettings={() => setActivePanel("settings")}
            onOpenStage={openStage}
            onExport={() => openStageControl("export-open")}
            onShare={() => openStageControl("share-open")}
          />
        </div>
        <StageFullscreenSlot>
          <StageSlot
            scene={session.scene}
            previewScene={session.previewScene}
            canUndo={session.canUndo}
            canRedo={session.canRedo}
            onUndo={session.undo}
            onRedo={session.redo}
            onSceneChange={session.replaceScene}
            artifact={uiArtifact}
            onArtifactChange={(next) => session.replaceArtifact(fromUiArtifact(next))}
          />
        </StageFullscreenSlot>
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
              artifactPrompt={session.artifact.artifactPrompt}
              customUserPrompt={session.settings.settings.customUserPrompt}
              contextPreview={lastUserMessage?.text ?? ""}
            />
          </div>
        </div>
      </div>
      <ChatBottomNav activePanel={activePanel} onSelectPanel={setActivePanel} />
    </div>
  );
}
