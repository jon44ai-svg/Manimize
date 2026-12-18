import { isRecord, parseJson } from "./guards.js";
import { parseProject, projectInvalidReason } from "./parse.js";
import type { ChatProject } from "./types.js";

/**
 * Project export/import as a versioned JSON envelope. Keys are excluded by
 * construction: ChatProject has no key fields, and both directions rebuild
 * the project field-by-field (parseProject), dropping anything else —
 * including key-like fields attached at runtime or smuggled into a file.
 */

export const PROJECT_EXPORT_FORMAT = "manimize.project";
export const PROJECT_EXPORT_VERSION = 1;

export function exportProject(project: ChatProject): string {
  const sanitized = parseProject(project);
  if (sanitized === null) {
    throw new Error(`Cannot export invalid project: ${projectInvalidReason(project)}`);
  }
  return JSON.stringify(
    {
      format: PROJECT_EXPORT_FORMAT,
      version: PROJECT_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      project: sanitized,
    },
    null,
    2,
  );
}

export function importProject(json: string): ChatProject {
  const envelope = parseJson(json);
  if (!isRecord(envelope)) throw new Error("Import failed: file is not valid JSON");
  if (envelope["format"] !== PROJECT_EXPORT_FORMAT) {
    throw new Error(`Import failed: expected format "${PROJECT_EXPORT_FORMAT}"`);
  }
  if (envelope["version"] !== PROJECT_EXPORT_VERSION) {
    throw new Error(`Import failed: unsupported export version ${String(envelope["version"])}`);
  }
  const reason = projectInvalidReason(envelope["project"]);
  if (reason !== null) throw new Error(`Import failed: ${reason}`);
  const project = parseProject(envelope["project"]);
  if (project === null) throw new Error("Import failed: project fields are missing or malformed");
  return project;
}
