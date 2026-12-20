import { validateArtifact, validateScene, type Artifact, type Scene } from "@manimize/ir";
import { isRecord, numberField, oneOf, stringField } from "./guards.js";
import type {
  StoredMessage,
  StoredPythonRun,
  StoredTurn,
  StoredTurnOutcome,
  StoredUsage,
} from "./types.js";

/** Stored-message parsing incl. turn extras (split from fields.ts). */

const MESSAGE_ROLES: readonly StoredMessage["role"][] = ["system", "user", "assistant"];

const TURN_OUTCOMES: readonly StoredTurnOutcome[] = [
  "scene",
  "patch",
  "artifact",
  "artifact-patch",
  "explain",
  "clarify",
  "python",
  "failed",
  "cancelled",
  "unknown",
];

/**
 * Message extras (usage/scene/turn) degrade to null when absent or
 * malformed — records written before they existed stay readable, and a
 * corrupt extra never invalidates the whole project.
 */
function parseStoredUsage(value: unknown): StoredUsage | null {
  if (!isRecord(value)) return null;
  return {
    inputTokens: numberField(value, "inputTokens"),
    outputTokens: numberField(value, "outputTokens"),
    costUsd: numberField(value, "costUsd"),
    reasoningTokens: numberField(value, "reasoningTokens"),
  };
}

function parseStoredScene(value: unknown): Scene | null {
  if (!isRecord(value)) return null;
  const result = validateScene(value);
  return result.ok ? result.scene : null;
}

function parseStoredArtifact(value: unknown): Artifact | null {
  if (!isRecord(value)) return null;
  const result = validateArtifact(value);
  return result.ok ? result.artifact : null;
}

function parseStoredTurn(value: unknown): StoredTurn | null {
  if (!isRecord(value)) return null;
  const outcome = oneOf(stringField(value, "outcome"), TURN_OUTCOMES);
  const providerLabel = stringField(value, "providerLabel");
  if (outcome === null || providerLabel === null) return null;
  const detail: string[] = [];
  if (Array.isArray(value["detail"])) {
    for (const line of value["detail"]) {
      if (typeof line === "string") detail.push(line);
    }
  }
  return {
    outcome,
    attempts: numberField(value, "attempts"),
    elapsedMs: numberField(value, "elapsedMs"),
    providerLabel,
    detail,
  };
}

const PYTHON_STATUSES: readonly StoredPythonRun["status"][] = ["ok", "error", "unavailable"];

function parseStoredPython(value: unknown): StoredPythonRun | null {
  if (!isRecord(value)) return null;
  const code = stringField(value, "code");
  const status = oneOf(stringField(value, "status"), PYTHON_STATUSES);
  if (code === null || status === null) return null;
  return {
    code,
    status,
    message: stringField(value, "message"),
    durationMs: numberField(value, "durationMs"),
  };
}

export function parseStoredMessage(value: unknown): StoredMessage | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, "id");
  const role = oneOf(stringField(value, "role"), MESSAGE_ROLES);
  const content = stringField(value, "content");
  const at = stringField(value, "at");
  if (id === null || role === null || content === null || at === null) return null;
  return {
    id,
    role,
    content,
    at,
    usage: parseStoredUsage(value["usage"]),
    scene: parseStoredScene(value["scene"]),
    artifact: parseStoredArtifact(value["artifact"]),
    python: parseStoredPython(value["python"]),
    turn: parseStoredTurn(value["turn"]),
  };
}
