import {
  pythonError,
  type PythonRunError,
  type PythonRunOutcome,
  type PythonSandboxPort,
} from "@manimize/manim-shim";
import type { SandboxError, SandboxResult, SandboxRunner } from "@manimize/sandbox";

/**
 * M4 adapter: manim-shim's dumb-executor port (exec shim, call
 * __manimize_run__, return envelope verbatim) on the sandbox emit
 * contract. Shim source runs as host-trusted `setupCode`; a host wrapper
 * calls `__manimize_run__(userCode)`, routes success through
 * `emit_scene` (host IR validation), and raises shim failures with the
 * envelope JSON after ENVELOPE_MARKER for the repair loop. Lazy: the
 * sandbox package + Pyodide worker/assets load only on a python turn.
 */
export const ENVELOPE_MARKER = "__MANIMIZE_ENVELOPE__:";

export function buildWrapperCode(userCode: string): string {
  return [
    "import json as _manimize_json",
    `_manimize_envelope = __manimize_run__(${JSON.stringify(userCode)})`,
    "_manimize_parsed = _manimize_json.loads(_manimize_envelope)",
    'if _manimize_parsed.get("ok"):',
    '    emit_scene(_manimize_parsed["scene"])',
    "else:",
    `    raise RuntimeError(${JSON.stringify(ENVELOPE_MARKER)} + _manimize_envelope)`,
    "",
  ].join("\n");
}

/** Extract the shim envelope JSON from a wrapper traceback, if present. */
function envelopeFromTraceback(traceback: string | undefined): string | null {
  if (traceback === undefined) return null;
  const start = traceback.lastIndexOf(ENVELOPE_MARKER);
  if (start < 0) return null;
  const rest = traceback.slice(start + ENVELOPE_MARKER.length);
  const line = rest.split("\n", 1)[0] ?? "";
  return line.startsWith("{") ? line : null;
}

function mapSandboxError(error: SandboxError): PythonRunError {
  const traceback = error.traceback ?? null;
  switch (error.code) {
    case "timeout":
    case "load_timeout":
      return pythonError("timeout", error.message, { traceback });
    case "invalid_scene": {
      const issues = (error.issues ?? [])
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join("; ");
      return pythonError(
        "invalid-scene",
        issues === "" ? error.message : `${error.message} ${issues}`,
        { traceback },
      );
    }
    case "python_error":
      return pythonError("runtime", error.message, { traceback });
    default:
      return pythonError("sandbox", error.message, { traceback });
  }
}

function outcomeFromResult(result: SandboxResult): PythonRunOutcome {
  if (result.ok) {
    return {
      status: "completed",
      envelopeJson: `{"ok":true,"scene":${result.emittedJson}}`,
      stdout: result.stdout,
      durationMs: result.durationMs,
    };
  }
  const envelopeJson = envelopeFromTraceback(result.error.traceback);
  if (envelopeJson !== null) {
    return {
      status: "completed",
      envelopeJson,
      stdout: result.stdout,
      durationMs: result.durationMs,
    };
  }
  const error = mapSandboxError(result.error);
  return { status: "failed", error, stdout: result.stdout, durationMs: result.durationMs };
}

async function loadRealRunner(): Promise<SandboxRunner> {
  const { createPyodideSandboxRunner } = await import("@manimize/sandbox");
  return createPyodideSandboxRunner({
    // Self-hosted assets (copy:pyodide); BASE_URL is "/" or "/Manimize/".
    indexURL: `${import.meta.env.BASE_URL}pyodide/`,
    workerFactory: () =>
      new Worker(new URL("./pythonWorker.ts", import.meta.url), { type: "module" }),
  });
}

function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

/** Port factory; `loadRunner` is the test seam. One runner is cached;
 * aborting a run disposes it so the next turn respawns the worker. */
export function createPythonSandboxPort(
  loadRunner: () => Promise<SandboxRunner> = loadRealRunner,
): PythonSandboxPort {
  let runnerPromise: Promise<SandboxRunner> | null = null;
  const getRunner = (): Promise<SandboxRunner> => {
    runnerPromise ??= loadRunner();
    return runnerPromise;
  };
  return {
    async run(request) {
      const startedAt = performance.now();
      const cancelled = (): PythonRunOutcome => ({
        status: "failed",
        error: pythonError("sandbox", "python run cancelled"),
        stdout: "",
        durationMs: Math.round(performance.now() - startedAt),
      });
      const signal = request.signal;
      if (signal?.aborted === true) return cancelled();
      const runner = await getRunner();
      // Re-check after the await: abort may have fired while loading.
      if (signal !== null && isAborted(signal)) return cancelled();
      const result = runner.run({
        code: buildWrapperCode(request.code),
        setupCode: request.shimSource,
        limits: { timeoutMs: request.timeoutMs },
      });
      if (signal === null) return outcomeFromResult(await result);
      let onAbort: () => void = () => undefined;
      const aborted = new Promise<"aborted">((resolve) => {
        onAbort = () => resolve("aborted");
        signal.addEventListener("abort", onAbort, { once: true });
      });
      const winner = await Promise.race([result, aborted]);
      signal.removeEventListener("abort", onAbort);
      if (winner === "aborted") {
        runner.dispose();
        runnerPromise = null;
        return cancelled();
      }
      return outcomeFromResult(winner);
    },
  };
}
