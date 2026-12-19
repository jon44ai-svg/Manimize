import type { PyodideAPI } from "pyodide";
import { buildPrelude } from "./prelude.js";
import type { SandboxLimits } from "./types.js";

/**
 * Execution core shared by the worker adapter and Node escape tests.
 * The prelude returns one JSON string, narrowed by the guard below.
 */
export type SandboxPyodide = PyodideAPI;

export type ExecuteStatus =
  | "ok"
  | "setup_error"
  | "python_error"
  | "no_scene_emitted"
  | "multiple_scenes_emitted"
  | "emitted_too_large"
  | "output_too_large";

export interface ExecuteOutcome {
  readonly status: ExecuteStatus;
  /** Emitted IR as a JSON string (host validates), or null. */
  readonly emittedJson: string | null;
  readonly errorType: string | null;
  readonly traceback: string | null;
  readonly stdout: string;
  readonly stderr: string;
}

const STATUSES: ReadonlySet<string> = new Set([
  "ok",
  "setup_error",
  "python_error",
  "no_scene_emitted",
  "multiple_scenes_emitted",
  "emitted_too_large",
  "output_too_large",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isExecuteStatus(value: unknown): value is ExecuteStatus {
  return typeof value === "string" && STATUSES.has(value);
}

function nullableString(value: unknown): string | null | undefined {
  return value === null || typeof value === "string" ? value : undefined;
}

export function parseExecuteOutcome(value: unknown): ExecuteOutcome | null {
  if (!isRecord(value) || !isExecuteStatus(value["status"])) return null;
  const emittedJson = nullableString(value["emitted"]);
  const errorType = nullableString(value["error_type"]);
  const traceback = nullableString(value["traceback"]);
  const stdout = value["stdout"];
  const stderr = value["stderr"];
  if (
    emittedJson === undefined ||
    errorType === undefined ||
    traceback === undefined ||
    typeof stdout !== "string" ||
    typeof stderr !== "string"
  ) {
    return null;
  }
  return { status: value["status"], emittedJson, errorType, traceback, stdout, stderr };
}

/**
 * Run user Python under the prelude. Synchronous by design: it executes
 * inside the dedicated worker, and the host enforces the time cap by
 * terminating that worker. Throws only on host/prelude malfunction —
 * user-code failures come back as structured outcomes.
 */
export interface ExecuteRequest {
  readonly code: string;
  readonly setupCode: string | null;
  readonly allowedModules: readonly string[];
  readonly limits: SandboxLimits;
}

export function executeInPyodide(
  pyodide: SandboxPyodide,
  request: ExecuteRequest,
): ExecuteOutcome {
  const { code, setupCode, allowedModules, limits } = request;
  const globals = pyodide.toPy({
    __manimize_code__: code,
    __manimize_setup__: setupCode ?? "",
    __manimize_max_output__: limits.maxOutputBytes,
    __manimize_max_emitted__: limits.maxEmittedBytes,
  });
  try {
    const raw = pyodide.runPython(buildPrelude(allowedModules), { globals });
    if (typeof raw !== "string") throw new Error("sandbox prelude returned a non-string");
    const outcome = parseExecuteOutcome(JSON.parse(raw));
    if (outcome === null) throw new Error("sandbox prelude returned a malformed outcome");
    return outcome;
  } finally {
    globals.destroy();
  }
}
