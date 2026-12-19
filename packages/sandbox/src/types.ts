import type { Scene, SceneIssue } from "@manimize/ir";

/**
 * Sandbox port (M4 stream A). LLM-authored Python runs default-deny in an
 * isolated worker and may only hand back scene IR through the whitelisted
 * `emit_scene(ir_dict)` Python API. The result is always structured data —
 * `run` never throws and never returns live objects from the sandbox.
 */

/** Hard caps for one run. Callers may only tighten these, never raise them. */
export interface SandboxLimits {
  /** Wall-clock cap for Python execution (load time excluded). Max 5000. */
  readonly timeoutMs: number;
  /** Wall-clock cap for lazy-loading the interpreter. Max 120000. */
  readonly loadTimeoutMs: number;
  /** UTF-8 byte cap for submitted Python source. */
  readonly maxCodeBytes: number;
  /** UTF-8 byte cap for captured stdout (stderr shares the same budget). */
  readonly maxOutputBytes: number;
  /** UTF-8 byte cap for the emitted IR JSON document. */
  readonly maxEmittedBytes: number;
}

export interface SandboxRequest {
  /** Python source. Must call `emit_scene(ir_dict)` exactly once. */
  readonly code: string;
  /**
   * Host-trusted Python (e.g. the manim shim) exec'd in the same
   * namespace before lockdown, with full builtins and real imports.
   * Never pass LLM/user source here — `code` is the untrusted tier.
   * Setup may register fake modules in `_manimize_importable` and must
   * exec any nested user code with `_manimize_user_builtins`.
   */
  readonly setupCode?: string;
  /** Per-run tightening of the runner limits (clamped to hard caps). */
  readonly limits?: Partial<SandboxLimits>;
}

export type SandboxErrorCode =
  | "invalid_request"
  | "code_too_large"
  | "load_failed"
  | "load_timeout"
  | "timeout"
  | "worker_failed"
  | "disposed"
  | "setup_failed"
  | "python_error"
  | "no_scene_emitted"
  | "multiple_scenes_emitted"
  | "emitted_too_large"
  | "output_too_large"
  | "invalid_scene";

export interface SandboxError {
  readonly code: SandboxErrorCode;
  readonly message: string;
  /** Python traceback tail for `python_error`, truncated to a fixed cap. */
  readonly traceback?: string;
  /** IR validation issues for `invalid_scene` (from @manimize/ir). */
  readonly issues?: readonly SceneIssue[];
}

export type SandboxResult =
  | {
      readonly ok: true;
      /** Scene IR validated on the host side with @manimize/ir Zod schema. */
      readonly scene: Scene;
      /** Emitted IR JSON verbatim (pre-validation), for envelope adapters. */
      readonly emittedJson: string;
      readonly stdout: string;
      readonly stderr: string;
      /** Execution wall time, excluding interpreter load. */
      readonly durationMs: number;
    }
  | {
      readonly ok: false;
      readonly error: SandboxError;
      readonly stdout: string;
      readonly stderr: string;
      readonly durationMs: number;
    };

/** Port implemented by the Pyodide worker adapter and by test fakes. */
export interface SandboxRunner {
  run(request: SandboxRequest): Promise<SandboxResult>;
  /** Terminate any live worker and reject future runs as `disposed`. */
  dispose(): void;
}

export function sandboxFailure(
  code: SandboxErrorCode,
  message: string,
  extra?: { traceback?: string; issues?: readonly SceneIssue[] },
): SandboxError {
  return {
    code,
    message,
    ...(extra?.traceback !== undefined ? { traceback: extra.traceback } : {}),
    ...(extra?.issues !== undefined ? { issues: extra.issues } : {}),
  };
}
