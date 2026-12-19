import {
  pythonError,
  type PythonRunError,
  type PythonRunOutcome,
  type PythonSandboxPort,
} from "@manimize/manim-shim";
import type { SandboxError, SandboxResult, SandboxRunner } from "@manimize/sandbox";

/**
 * M4 integration adapter: manim-shim's dumb-executor port
 * (exec shim, call __manimize_run__, return envelope verbatim) on top of
 * the sandbox runner's emit contract. Reconciliation: the shim source
 * runs as host-trusted `setupCode` (pre-lockdown tier), then a tiny
 * host-generated wrapper calls `__manimize_run__(userCode)`; on success
 * it hands the scene to `emit_scene` (host IR validation in the
 * sandbox), on shim failure it raises with the envelope JSON after
 * ENVELOPE_MARKER so the structured error survives for the repair loop.
 * User code itself only ever runs in the shim's restricted namespace.
 *
 * Lazy: the sandbox package (and its Pyodide worker + self-hosted
 * assets) loads only when a python turn actually runs.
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
export function envelopeFromTraceback(traceback: string | undefined): string | null {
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
  return {
    status: "failed",
    error: mapSandboxError(result.error),
    stdout: result.stdout,
    durationMs: result.durationMs,
  };
}

async function loadRealRunner(): Promise<SandboxRunner> {
  const { createPyodideSandboxRunner } = await import("@manimize/sandbox");
  return createPyodideSandboxRunner({
    // Self-hosted at build time (copy-pyodide-assets.mjs); BASE_URL is
    // "/" locally and "/Manimize/" on Pages. Fetched only on python runs.
    indexURL: `${import.meta.env.BASE_URL}pyodide/`,
    workerFactory: () =>
      new Worker(new URL("./pythonWorker.ts", import.meta.url), { type: "module" }),
  });
}

/**
 * Port factory; `loadRunner` is the test seam (fake/in-process runners).
 * One runner is cached and reused; aborting a run disposes it (killing
 * the worker) so the next python turn respawns a fresh interpreter.
 */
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
      if (request.signal?.aborted === true) return cancelled();
      const runner = await getRunner();
      if (request.signal?.aborted === true) return cancelled();
      const result = runner.run({
        code: buildWrapperCode(request.code),
        setupCode: request.shimSource,
        limits: { timeoutMs: request.timeoutMs },
      });
      if (request.signal === null) return outcomeFromResult(await result);
      const signal = request.signal;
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
