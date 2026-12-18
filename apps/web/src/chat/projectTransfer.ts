import { projectStore, type ChatProject } from "../storage/index";
import { CURRENT_PROJECT_ID, EXPORT_FILENAME } from "./config";
import { normalizeProject } from "./normalizeStorage";
import type { ProjectSnapshot } from "./types";

/**
 * Autosave via stream E projectStore (IndexedDB); export/import as a
 * ProjectSnapshot JSON file (provider config included, keys absent by
 * construction). Storage-layer exportProject/importProject cover the
 * ChatProject envelope; the UI file format additionally carries provider
 * selection so an imported project restores its endpoint.
 */

function toChatProject(snapshot: ProjectSnapshot): ChatProject {
  const now = new Date().toISOString();
  return {
    id: CURRENT_PROJECT_ID,
    title: snapshot.scene.title,
    createdAt: snapshot.exportedAt,
    updatedAt: now,
    messages: snapshot.messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.text,
      at: message.at,
    })),
    scene: snapshot.scene,
    snapshots: [],
    decisionLog: snapshot.decisionLog,
    sliderValues: {},
  };
}

export async function saveProjectAutosave(snapshot: ProjectSnapshot): Promise<void> {
  try {
    await projectStore.save(toChatProject(snapshot));
  } catch {
    // Autosave is best-effort; export remains the durable path.
  }
}

export async function loadProjectAutosave(): Promise<ProjectSnapshot | null> {
  try {
    const project = await projectStore.get(CURRENT_PROJECT_ID);
    if (project === null || project.scene === null) return null;
    return normalizeProject({
      exportedAt: project.updatedAt,
      messages: project.messages,
      scene: project.scene,
      decisionLog: project.decisionLog,
    });
  } catch {
    return null;
  }
}

function downloadBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = EXPORT_FILENAME;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function downloadProjectExport(snapshot: ProjectSnapshot): Promise<void> {
  downloadBlob(new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }));
}

export async function readProjectImport(file: File): Promise<ProjectSnapshot | null> {
  try {
    const parsed: unknown = JSON.parse(await file.text());
    return normalizeProject(parsed);
  } catch {
    return null;
  }
}
