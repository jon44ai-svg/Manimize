import { useCallback, useState } from "react";
import type { DecisionLogEntry } from "@manimize/llm";
import { downloadProjectExport, readProjectImport } from "./projectTransfer";
import { greetingMessage, mergeDecisionLog } from "./sessionMessages";
import { useGenerationTurn } from "./useGenerationTurn";
import { useProjectAutosave } from "./useProjectAutosave";
import { useSceneHistory } from "./useSceneHistory";
import { useSettings } from "./useSettings";
import type { ChatSession } from "./controllerTypes";
import type { ChatMessageView, ProjectSnapshot } from "./types";

/**
 * Chat session composition: settings/keys (useSettings), generation
 * lifecycle (useGenerationTurn), scene history (useSceneHistory),
 * persistence (useProjectAutosave/projectTransfer). This hook owns only
 * messages, the decision log, and the template hint.
 */
export function useChatSession(): ChatSession {
  const settings = useSettings();
  const history = useSceneHistory();
  const turn = useGenerationTurn();
  const [messages, setMessages] = useState<readonly ChatMessageView[]>(() => [
    greetingMessage(settings.isMock),
  ]);
  const [decisionLog, setDecisionLog] = useState<readonly DecisionLogEntry[]>([]);
  const [templateHint, setTemplateHint] = useState<string | null>(null);

  const snapshot = useCallback((): ProjectSnapshot => {
    const view = settings.settings;
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      messages,
      scene: history.scene,
      decisionLog,
      provider: view.provider,
      decisionProvider: view.decisionEnabled ? view.decisionProvider : null,
    };
  }, [messages, history.scene, decisionLog, settings.settings]);

  useProjectAutosave(settings.isMock, snapshot, (saved) => {
    setMessages(saved.messages);
    history.reset(saved.scene);
    setDecisionLog(saved.decisionLog);
  });

  const send = useCallback(
    (prompt: string) =>
      turn.send(prompt, {
        settings,
        messages,
        scene: history.scene,
        appendMessages: (added) => setMessages((prev) => [...prev, ...added]),
        onScene: history.push,
        onDecisionEntries: (entries) => setDecisionLog((prev) => mergeDecisionLog(prev, entries)),
        onTemplateHint: setTemplateHint,
      }),
    [turn, settings, messages, history],
  );

  const importFile = useCallback(
    async (file: File) => {
      const imported = await readProjectImport(file);
      if (imported === null) {
        turn.fail(settings, "That file is not a valid Manimize project export.", null);
        return;
      }
      setMessages(
        imported.messages.length > 0 ? imported.messages : [greetingMessage(settings.isMock)],
      );
      history.reset(imported.scene);
      turn.clearPreview();
      setDecisionLog(imported.decisionLog);
      setTemplateHint(null);
      turn.setError(null);
      turn.setPhase("idle");
      settings.applyImportedSettings(imported.provider, imported.decisionProvider);
      turn.setStatusText(`Imported “${imported.scene.title}”`);
    },
    [turn, history, settings],
  );

  return {
    settings,
    messages,
    phase: turn.phase,
    statusText: turn.statusText,
    streamingText: turn.streamingText,
    error: turn.error,
    usage: turn.usage,
    scene: history.scene,
    previewScene: turn.previewScene,
    decisionLog,
    templateHint,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    send,
    cancel: turn.cancel,
    undo: () => {
      turn.clearPreview();
      history.undo();
    },
    redo: () => {
      turn.clearPreview();
      history.redo();
    },
    exportFile: async () => {
      await downloadProjectExport(snapshot());
      turn.setStatusText("Project exported (no API keys included)");
    },
    importFile,
  };
}
