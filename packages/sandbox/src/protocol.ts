import { parseExecuteOutcome, type ExecuteOutcome } from "./execute.js";
import type { SandboxLimits } from "./types.js";

/** Host ⇄ sandbox worker messages. Both sides narrow `unknown` with guards. */
export interface SandboxWorkerRequest {
  readonly type: "run";
  readonly id: number;
  readonly code: string;
  /** Host-trusted setup source (see SandboxRequest.setupCode), or null. */
  readonly setupCode: string | null;
  readonly limits: SandboxLimits;
  readonly allowedModules: readonly string[];
  /** Base URL the Pyodide assets are served from (pinned CDN or self-host). */
  readonly indexURL: string;
}

export type SandboxWorkerResponse =
  | { readonly type: "loaded"; readonly id: number }
  | { readonly type: "result"; readonly id: number; readonly outcome: ExecuteOutcome }
  | { readonly type: "load_error"; readonly id: number; readonly message: string }
  | { readonly type: "worker_error"; readonly id: number; readonly message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLimits(value: unknown): value is SandboxLimits {
  if (!isRecord(value)) return false;
  return (
    typeof value["timeoutMs"] === "number" &&
    typeof value["loadTimeoutMs"] === "number" &&
    typeof value["maxCodeBytes"] === "number" &&
    typeof value["maxOutputBytes"] === "number" &&
    typeof value["maxEmittedBytes"] === "number"
  );
}

export function isSandboxWorkerRequest(value: unknown): value is SandboxWorkerRequest {
  if (!isRecord(value)) return false;
  return (
    value["type"] === "run" &&
    typeof value["id"] === "number" &&
    typeof value["code"] === "string" &&
    (value["setupCode"] === null || typeof value["setupCode"] === "string") &&
    typeof value["indexURL"] === "string" &&
    isLimits(value["limits"]) &&
    Array.isArray(value["allowedModules"]) &&
    value["allowedModules"].every((name) => typeof name === "string")
  );
}

export function isSandboxWorkerResponse(value: unknown): value is SandboxWorkerResponse {
  if (!isRecord(value) || typeof value["id"] !== "number") return false;
  switch (value["type"]) {
    case "loaded":
      return true;
    case "result":
      return parseExecuteOutcome(normalizeOutcome(value["outcome"])) !== null;
    case "load_error":
    case "worker_error":
      return typeof value["message"] === "string";
    default:
      return false;
  }
}

/**
 * Outcomes cross the worker boundary in host shape (camelCase), while the
 * prelude emits snake_case. Accept the host shape here by re-keying it for
 * the shared parser; anything else fails the guard.
 */
function normalizeOutcome(value: unknown): unknown {
  if (!isRecord(value)) return value;
  return {
    status: value["status"],
    emitted: value["emittedJson"],
    error_type: value["errorType"],
    traceback: value["traceback"],
    stdout: value["stdout"],
    stderr: value["stderr"],
  };
}

export function outcomeFromResponse(value: unknown): ExecuteOutcome | null {
  return parseExecuteOutcome(normalizeOutcome(value));
}
