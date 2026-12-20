import { artifactWithScene, type Artifact, type Scene } from "@manimize/ir";
import type { DecisionLogEntry } from "@manimize/llm";
import type { ChatMessageView, ProjectSnapshot, SettingsView } from "./types";

/**
 * Build the export/autosave snapshot. The artifact is reconciled with
 * the current scene first: its first diagram tracks scene edits
 * (patch/slider/undo), so scene and artifact never disagree on disk.
 */
export function buildSnapshot(input: {
  readonly messages: readonly ChatMessageView[];
  readonly scene: Scene;
  readonly artifact: Artifact;
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly settings: SettingsView;
}): ProjectSnapshot {
  const now = new Date().toISOString();
  const view = input.settings;
  return {
    version: 1,
    exportedAt: now,
    messages: input.messages,
    scene: input.scene,
    artifact: artifactWithScene(input.artifact, input.scene, now),
    decisionLog: input.decisionLog,
    provider: view.provider,
    decisionProvider: view.decisionEnabled ? view.decisionProvider : null,
  };
}
