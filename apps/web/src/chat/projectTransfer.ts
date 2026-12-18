import { exportProject, importProject, projectStore } from "../storage/index";
import { CURRENT_PROJECT_ID, EXPORT_FILENAME } from "./config";
import { isRecord } from "./normalize";
import { normalizeProject } from "./normalizeStorage";
import type { ProjectSnapshot } from "./types";

/**
 * Autosave + export/import adapters over stream E.
 * Assumed shapes: projectStore.save(record) / projectStore.load(id)
 * (put/get probed as fallbacks), exportProject(snapshot): string | Blob,
 * importProject(text): ProjectSnapshot-like (sync or Promise).
 * Snapshots contain no keys by construction (see ProjectSnapshot).
 */

type StoreMethod = (...args: readonly unknown[]) => unknown;

function storeMethod(names: readonly string[]): StoreMethod | null {
  const store: unknown = projectStore;
  if (!isRecord(store)) return null;
  for (const name of names) {
    const candidate = store[name];
    if (typeof candidate === "function") {
      return (...args: readonly unknown[]) => Reflect.apply(candidate, store, [...args]);
    }
  }
  return null;
}

export async function saveProjectAutosave(snapshot: ProjectSnapshot): Promise<void> {
  const save = storeMethod(["save", "put", "set"]);
  if (save === null) return;
  try {
    await save({ id: CURRENT_PROJECT_ID, ...snapshot });
  } catch {
    // Autosave is best-effort; export remains the durable path.
  }
}

export async function loadProjectAutosave(): Promise<ProjectSnapshot | null> {
  const load = storeMethod(["load", "get", "read"]);
  if (load === null) return null;
  try {
    const raw: unknown = await load(CURRENT_PROJECT_ID);
    const unwrapped = isRecord(raw) && "project" in raw ? raw["project"] : raw;
    return normalizeProject(unwrapped);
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
  try {
    const exported: unknown = await exportProject(snapshot);
    if (exported instanceof Blob) {
      downloadBlob(exported);
      return;
    }
    if (typeof exported === "string" && exported.length > 0) {
      downloadBlob(new Blob([exported], { type: "application/json" }));
      return;
    }
  } catch {
    // Fall through to the local serializer below.
  }
  downloadBlob(new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }));
}

export async function readProjectImport(file: File): Promise<ProjectSnapshot | null> {
  const text = await file.text();
  try {
    const imported: unknown = await importProject(text);
    const normalized = normalizeProject(imported);
    if (normalized !== null) return normalized;
  } catch {
    // Fall through to parsing the file ourselves.
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return normalizeProject(parsed);
  } catch {
    return null;
  }
}
