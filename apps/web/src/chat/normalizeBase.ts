import { validateArtifact, validateScene, type Artifact, type Scene } from "@manimize/ir";
import type { PythonRunView } from "./types";

/** Primitive readers shared by the normalize* boundary modules. */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asScene(value: unknown): Scene | null {
  if (!isRecord(value)) return null;
  const result = validateScene(value);
  return result.ok ? result.scene : null;
}

export function asArtifact(value: unknown): Artifact | null {
  if (!isRecord(value)) return null;
  const result = validateArtifact(value);
  return result.ok ? result.artifact : null;
}

export function asPythonRun(value: unknown): PythonRunView | null {
  if (!isRecord(value)) return null;
  const code = asString(value["code"]);
  const status = value["status"];
  if (code === null || (status !== "ok" && status !== "error" && status !== "unavailable")) {
    return null;
  }
  return {
    code,
    status,
    message: asString(value["message"]),
    durationMs: asNumber(value["durationMs"]),
  };
}
