import { useCallback, useState } from "react";
import {
  artifactFromScene,
  artifactWithScene,
  firstDiagramScene,
  type Artifact,
} from "@manimize/ir";
import type { DecisionLogEntry } from "@manimize/llm";
import { toastForSaveResult } from "../platform/index";
import { downloadProjectExport, readProjectImport } from "./projectTransfer";
import { greetingMessage, isPristine, mergeDecisionLog } from "./sessionMessages";
import { buildSnapshot } from "./sessionSnapshot";
import { starterScene } from "./starterScene";
import { useConversations } from "./useConversations";
import { useGenerationTurn } from "./useGenerationTurn";
import { useSceneHistory } from "./useSceneHistory";
import { useSettings } from "./useSettings";
import type { ChatSession } from "./controllerTypes";
import type { ChatMessageView, ProjectSnapshot } from "./types";
const nowIso = (): string => new Date().toISOString();
/** Chat session composition; owns messages, artifact, decision log. */
export function useChatSession(): ChatSession {
  const settings = useSettings();
  const history = useSceneHistory();
  const turn = useGenerationTurn();
  const [messages, setMessages] = useState<readonly ChatMessageView[]>(() => [
    greetingMessage(settings.isMock),
  ]);
  const [decisionLog, setDecisionLog] = useState<readonly DecisionLogEntry[]>([]);
  const [templateHint, setTemplateHint] = useState<string | null>(null);
  const starterArtifact = (): Artifact => artifactFromScene(starterScene(), { at: nowIso() });
  const [artifact, setArtifact] = useState<Artifact>(starterArtifact);
  const snapshot = useCallback(
    (): ProjectSnapshot =>
      buildSnapshot({
        messages,
        scene: history.scene,
        artifact,
        decisionLog,
        settings: settings.settings,
      }),
    [messages, history.scene, artifact, decisionLog, settings.settings],
  );
  const applySnapshot = useCallback(
    (saved: ProjectSnapshot) => {
      setMessages(saved.messages.length > 0 ? saved.messages : [greetingMessage(settings.isMock)]);
      history.reset(saved.scene);
      setArtifact(saved.artifact);
      setDecisionLog(saved.decisionLog);
      setTemplateHint(null);
      turn.reset();
    },
    [history, settings.isMock, turn],
  );
  const resetFresh = useCallback(() => {
    const starter = starterScene();
    setMessages([greetingMessage(settings.isMock)]);
    history.reset(starter);
    setArtifact(artifactFromScene(starter, { at: nowIso() }));
    setDecisionLog([]);
    setTemplateHint(null);
    turn.reset();
  }, [history, settings.isMock, turn]);
  const { newConversation, ...conversations } = useConversations({
    isMock: settings.isMock,
    snapshot,
    applySnapshot,
    resetFresh,
    isPristineCurrent: () => isPristine(messages),
  });
  const send = useCallback(
    (prompt: string) =>
      turn.send(prompt, {
        settings,
        messages,
        scene: history.scene,
        artifact: artifactWithScene(artifact, history.scene, nowIso()),
        appendMessages: (added) => setMessages((prev) => [...prev, ...added]),
        onScene: (scene) => {
          history.push(scene);
          // Scene-kind turns: sync artifact first diagram with new scene.
          setArtifact((prev) => artifactWithScene(prev, scene, nowIso()));
        },
        onArtifact: setArtifact,
        onDecisionEntries: (entries) => setDecisionLog((prev) => mergeDecisionLog(prev, entries)),
        onTemplateHint: setTemplateHint,
      }),
    [turn, settings, messages, history, artifact],
  );
  const importFile = useCallback(
    async (file: File) => {
      const imported = await readProjectImport(file);
      if (imported === null) {
        turn.fail(settings, "That file is not a valid Manimize project export.", null);
        return;
      }
      await newConversation(); // the file's provider is never applied: keys would follow its URL
      applySnapshot(imported);
      turn.setStatusText(`Imported “${imported.scene.title}”`);
    },
    [turn, settings, applySnapshot, newConversation],
  );
  return {
    settings,
    messages,
    artifact,
    decisionLog,
    templateHint,
    phase: turn.phase,
    statusText: turn.statusText,
    streamingText: turn.streamingText,
    error: turn.error,
    usage: turn.usage,
    startedAt: turn.startedAt,
    scene: history.scene,
    previewScene: turn.previewScene,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    conversations: conversations.conversations,
    currentConversationId: conversations.currentId,
    newConversation,
    selectConversation: conversations.selectConversation,
    deleteConversation: conversations.deleteConversation,
    send,
    cancel: turn.cancel,
    replaceScene: history.replace,
    replaceArtifact: (next: Artifact) => {
      setArtifact(next);
      const first = firstDiagramScene(next);
      if (first !== null) history.replace(first);
    },
    undo: () => {
      turn.clearPreview();
      history.undo();
    },
    redo: () => {
      turn.clearPreview();
      history.redo();
    },
    exportFile: async () => {
      const outcome = toastForSaveResult(await downloadProjectExport(snapshot()));
      turn.setStatusText(
        outcome.kind === "failed"
          ? `Project export failed: ${outcome.detail}`
          : "Project exported (no API keys included)",
      );
    },
    importFile,
  };
}
