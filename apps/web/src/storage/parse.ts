import {
  artifactFromScene,
  validateArtifact,
  validateScene,
  type Artifact,
  type Scene,
} from "@manimize/ir";
import { isRecord, numberRecord, parseArray, stringField, type JsonRecord } from "./guards.js";
import { parseDecisionLogEntry, parseStoredMessage } from "./fields.js";
import type { ChatProject, SceneSnapshot } from "./types.js";

/**
 * Validate an untrusted project value (IndexedDB read or imported file).
 * Rebuilds field-by-field: unknown fields — including any key-like fields —
 * are dropped. Scenes are normalized through validateScene. Null = invalid.
 */

function parseSceneOrNull(value: unknown): Scene | null {
  const result = validateScene(value);
  return result.ok ? result.scene : null;
}

function parseSnapshot(value: unknown): SceneSnapshot | null {
  if (!isRecord(value)) return null;
  const hash = stringField(value, "hash");
  const at = stringField(value, "at");
  const scene = parseSceneOrNull(value["scene"]);
  if (hash === null || at === null || scene === null) return null;
  return { hash, scene, at };
}

/** Stored artifact, migrated from the scene when absent; undefined = invalid. */
function parseArtifactField(
  record: JsonRecord,
  scene: Scene | null,
  updatedAt: string | null,
): Artifact | null | undefined {
  const value = record["artifact"];
  if (value === undefined || value === null) {
    if (scene === null) return null;
    return artifactFromScene(scene, { at: updatedAt ?? new Date(0).toISOString() });
  }
  const result = validateArtifact(value);
  return result.ok ? result.artifact : undefined;
}

function parseProjectFields(record: JsonRecord): ChatProject | null {
  const id = stringField(record, "id");
  const title = stringField(record, "title");
  const createdAt = stringField(record, "createdAt");
  const updatedAt = stringField(record, "updatedAt");
  const messages = parseArray(record["messages"], parseStoredMessage);
  const snapshots = parseArray(record["snapshots"], parseSnapshot);
  const decisionLog = parseArray(record["decisionLog"], parseDecisionLogEntry);
  const sliderValues = numberRecord(record["sliderValues"]);
  const sceneValue = record["scene"];
  const scene = sceneValue === null ? null : parseSceneOrNull(sceneValue);
  const artifact = parseArtifactField(record, scene, updatedAt);
  if (
    id === null ||
    title === null ||
    createdAt === null ||
    updatedAt === null ||
    messages === null ||
    snapshots === null ||
    decisionLog === null ||
    sliderValues === null ||
    artifact === undefined ||
    (sceneValue !== null && scene === null)
  ) {
    return null;
  }
  return {
    id,
    title,
    createdAt,
    updatedAt,
    messages,
    scene,
    artifact,
    snapshots,
    decisionLog,
    sliderValues,
  };
}

export function parseProject(value: unknown): ChatProject | null {
  return isRecord(value) ? parseProjectFields(value) : null;
}

/**
 * Human-readable reason a project value is invalid, for import errors.
 * Returns null when the project is valid. Scene problems surface the
 * IR validator's own message.
 */
export function projectInvalidReason(value: unknown): string | null {
  if (!isRecord(value)) return "project is not an object";
  const sceneValue = value["scene"];
  if (sceneValue !== null && sceneValue !== undefined) {
    const result = validateScene(sceneValue);
    if (!result.ok) return `invalid scene: ${result.error.message}`;
  }
  const snapshots = value["snapshots"];
  if (Array.isArray(snapshots)) {
    for (const snapshot of snapshots) {
      if (isRecord(snapshot)) {
        const result = validateScene(snapshot["scene"]);
        if (!result.ok) return `invalid snapshot scene: ${result.error.message}`;
      }
    }
  }
  return parseProject(value) === null ? "project fields are missing or malformed" : null;
}
