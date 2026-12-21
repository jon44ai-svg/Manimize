import { datedExportFilename, saveFile } from "../platform/index";
import type { SaveFileResult } from "../platform/index";
import { projectStore, type ChatProject } from "../storage/index";
import { EXPORT_FILENAME_STEM } from "./config";
import { normalizeProject } from "./normalizeStorage";
import { conversationTitle } from "./sessionMessages";
import type { ConversationSummary, ProjectSnapshot } from "./types";

/**
 * Conversation persistence via the projectStore (IndexedDB): one
 * ChatProject per conversation, autosaved under its own id. Export/
 * import stays a ProjectSnapshot JSON file (provider config included,
 * keys absent by construction).
 */

export interface LoadedConversation {
  readonly summary: ConversationSummary;
  readonly createdAt: string;
  readonly snapshot: ProjectSnapshot;
}

function toChatProject(id: string, createdAt: string, snapshot: ProjectSnapshot): ChatProject {
  return {
    id,
    title: conversationTitle(snapshot.messages, snapshot.scene),
    createdAt,
    updatedAt: new Date().toISOString(),
    messages: snapshot.messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.text,
      at: message.at,
      usage: message.usage,
      scene: message.scene,
      artifact: message.artifact ?? null,
      python: message.python,
      turn: message.turn,
    })),
    scene: snapshot.scene,
    artifact: snapshot.artifact,
    snapshots: [],
    decisionLog: snapshot.decisionLog,
    sliderValues: {},
  };
}

function fromChatProject(project: ChatProject): LoadedConversation | null {
  if (project.scene === null) return null;
  const snapshot = normalizeProject({
    exportedAt: project.updatedAt,
    messages: project.messages,
    scene: project.scene,
    artifact: project.artifact,
    decisionLog: project.decisionLog,
  });
  if (snapshot === null) return null;
  return {
    summary: { id: project.id, title: project.title, updatedAt: project.updatedAt },
    createdAt: project.createdAt,
    snapshot,
  };
}

/** All stored conversations, most recently updated first (store order). */
export async function listStoredConversations(): Promise<readonly LoadedConversation[]> {
  try {
    const projects = await projectStore.list();
    const loaded: LoadedConversation[] = [];
    for (const project of projects) {
      const conversation = fromChatProject(project);
      if (conversation !== null) loaded.push(conversation);
    }
    return loaded;
  } catch {
    return [];
  }
}

export async function loadStoredConversation(id: string): Promise<LoadedConversation | null> {
  try {
    const project = await projectStore.get(id);
    return project === null ? null : fromChatProject(project);
  } catch {
    return null;
  }
}

export async function saveConversation(
  id: string,
  createdAt: string,
  snapshot: ProjectSnapshot,
): Promise<ConversationSummary | null> {
  try {
    const project = toChatProject(id, createdAt, snapshot);
    await projectStore.save(project);
    return { id: project.id, title: project.title, updatedAt: project.updatedAt };
  } catch {
    // Autosave is best-effort; export remains the durable path.
    return null;
  }
}

export async function deleteStoredConversation(id: string): Promise<void> {
  try {
    await projectStore.delete(id);
  } catch {
    // Best-effort: the list entry is removed locally either way.
  }
}

/** Save the project JSON via the platform port (never a blob anchor:
 * Android WebView ignores those). Caller toasts the result. */
export function downloadProjectExport(snapshot: ProjectSnapshot): Promise<SaveFileResult> {
  return saveFile({
    filename: datedExportFilename(snapshot.scene.title || EXPORT_FILENAME_STEM, "json", new Date()),
    mimeType: "application/json",
    data: JSON.stringify(snapshot, null, 2),
  });
}

export async function readProjectImport(file: File): Promise<ProjectSnapshot | null> {
  try {
    const parsed: unknown = JSON.parse(await file.text());
    return normalizeProject(parsed);
  } catch {
    return null;
  }
}
