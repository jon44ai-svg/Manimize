import { parseProject } from "../storage/parse";
import type { ChatProject } from "../storage/types";
import { ARTIFACT_KIND_PROJECT, FORBIDDEN_SYNC_FIELDS } from "./config";
import { AccountError, type ArtifactRecord } from "./types";

/**
 * Artifact payload construction. The payload is rebuilt field-by-field
 * from an allowlist, so nothing outside the artifact model — above all
 * BYOK API keys, which are not part of ChatProject — can enter a sync
 * payload even if a polluted object is handed in. A deep forbidden-field
 * scan is the second belt; it throws rather than syncing a suspect row.
 */

function artifactPayload(project: ChatProject): ChatProject {
  return {
    id: project.id,
    title: project.title,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    messages: project.messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      at: message.at,
      usage: message.usage ?? null,
      scene: message.scene ?? null,
      artifact: message.artifact ?? null,
      python: message.python ?? null,
      turn: message.turn ?? null,
    })),
    scene: project.scene,
    artifact: project.artifact,
    snapshots: project.snapshots.map((snapshot) => ({
      hash: snapshot.hash,
      scene: snapshot.scene,
      at: snapshot.at,
    })),
    decisionLog: project.decisionLog,
    sliderValues: { ...project.sliderValues },
  };
}

export function projectToArtifact(project: ChatProject): ArtifactRecord {
  return {
    artifactId: project.id,
    kind: ARTIFACT_KIND_PROJECT,
    updatedAt: project.updatedAt,
    deletedAt: null,
    payload: artifactPayload(project),
  };
}

export function tombstoneArtifact(artifactId: string, deletedAtIso: string): ArtifactRecord {
  return {
    artifactId,
    kind: ARTIFACT_KIND_PROJECT,
    updatedAt: deletedAtIso,
    deletedAt: deletedAtIso,
    payload: null,
  };
}

/** Throw if any forbidden key-like field name appears anywhere nested. */
export function assertNoKeyMaterial(value: unknown, path = "payload"): void {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertNoKeyMaterial(entry, `${path}[${index}]`));
    return;
  }
  if (typeof value !== "object" || value === null) return;
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_SYNC_FIELDS.includes(key.toLowerCase())) {
      throw new AccountError(
        "invalid-input",
        `Refusing to sync: forbidden field "${key}" at ${path}. API keys never sync.`,
      );
    }
    assertNoKeyMaterial(entry, `${path}.${key}`);
  }
}

/** Validate a record about to leave the device (allowlist + scan). */
export function checkedOutgoingRecord(record: ArtifactRecord): ArtifactRecord {
  if (record.payload === null) return record;
  const checked: ArtifactRecord = { ...record, payload: artifactPayload(record.payload) };
  assertNoKeyMaterial(checked.payload);
  return checked;
}

/** Validate an untrusted remote payload; null when it is not a project. */
export function parseArtifactPayload(value: unknown): ChatProject | null {
  return parseProject(value);
}
