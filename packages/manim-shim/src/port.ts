/**
 * Sandbox port: the seam between the manim shim (this package) and a
 * Python runner (stream A: Pyodide worker first, docs/SANDBOXING.md).
 *
 * Runner contract — deliberately dumb, all semantics live in the shim:
 * 1. Start an isolated Python environment (no keys/env/network; the
 *    runner owns every sandbox guarantee, this port assumes them).
 * 2. Exec `shimSource` in a fresh namespace.
 * 3. Call `__manimize_run__(code)` and return its string result as
 *    `envelopeJson` verbatim. The shim execs the user code, finds the
 *    Scene, and returns {ok:true,scene} or {ok:false,error:{...}}.
 * 4. Enforce `timeoutMs` and `signal`; on timeout/abort/crash return
 *    status "failed" with a structured error instead of throwing.
 *    A runner may throw only for programmer error; runPythonScene
 *    still maps a throw to a "sandbox" failure.
 * Stdout is whatever the user code printed, capped by the runner.
 */

export type PythonErrorKind =
  | "unsupported"
  | "syntax"
  | "runtime"
  | "no-scene"
  | "invalid-scene"
  | "timeout"
  | "sandbox";

export interface PythonRunError {
  readonly kind: PythonErrorKind;
  readonly message: string;
  /** Unsupported feature name (kind "unsupported"); null otherwise. */
  readonly feature: string | null;
  /** What to use instead — fed to the LLM repair loop verbatim. */
  readonly alternatives: readonly string[];
  readonly traceback: string | null;
}

export interface PythonRunRequest {
  /** User/LLM Python code defining a Scene subclass. */
  readonly code: string;
  /** Shim source to exec first (MANIM_SHIM_SOURCE). */
  readonly shimSource: string;
  readonly timeoutMs: number;
  readonly signal: AbortSignal | null;
}

export type PythonRunOutcome =
  | {
      readonly status: "completed";
      /** __manimize_run__ return value, verbatim. */
      readonly envelopeJson: string;
      readonly stdout: string;
      readonly durationMs: number;
    }
  | {
      readonly status: "failed";
      readonly error: PythonRunError;
      readonly stdout: string;
      readonly durationMs: number;
    };

export interface PythonSandboxPort {
  run(request: PythonRunRequest): Promise<PythonRunOutcome>;
}

export function pythonError(
  kind: PythonErrorKind,
  message: string,
  extras: {
    readonly feature?: string | null;
    readonly alternatives?: readonly string[];
    readonly traceback?: string | null;
  } = {},
): PythonRunError {
  return {
    kind,
    message,
    feature: extras.feature ?? null,
    alternatives: extras.alternatives ?? [],
    traceback: extras.traceback ?? null,
  };
}

/** One-line rendering for repair turns and the chat status card. */
export function formatPythonError(error: PythonRunError): string {
  const alternatives =
    error.alternatives.length > 0 ? ` Alternatives: ${error.alternatives.join("; ")}` : "";
  return `[python:${error.kind}] ${error.message}${alternatives}`;
}
