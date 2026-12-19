import type { PythonRunError, PythonRunOutcome, PythonSandboxPort } from "./port.js";

/**
 * Scripted sandbox port for tests and UI development before the real
 * runner (stream A) lands. Each run consumes the next scripted step;
 * an exhausted script fails as a sandbox error instead of hanging.
 * Requests are recorded so tests can assert code/shim/timeout wiring.
 */

export type MockPythonStep =
  | { readonly envelopeJson: string; readonly stdout?: string }
  | { readonly scene: unknown; readonly stdout?: string }
  | { readonly error: PythonRunError; readonly stdout?: string };

export interface MockPythonSandbox {
  readonly port: PythonSandboxPort;
  readonly requests: readonly { readonly code: string; readonly timeoutMs: number }[];
}

export function createMockPythonSandbox(steps: readonly MockPythonStep[]): MockPythonSandbox {
  const queue = [...steps];
  const requests: { code: string; timeoutMs: number }[] = [];
  const port: PythonSandboxPort = {
    run: (request) => {
      requests.push({ code: request.code, timeoutMs: request.timeoutMs });
      const step = queue.shift();
      if (step === undefined) {
        const outcome: PythonRunOutcome = {
          status: "failed",
          error: {
            kind: "sandbox",
            message: "mock python sandbox exhausted",
            feature: null,
            alternatives: [],
            traceback: null,
          },
          stdout: "",
          durationMs: 1,
        };
        return Promise.resolve(outcome);
      }
      const stdout = step.stdout ?? "";
      if ("error" in step) {
        return Promise.resolve({ status: "failed", error: step.error, stdout, durationMs: 1 });
      }
      const envelopeJson =
        "envelopeJson" in step
          ? step.envelopeJson
          : JSON.stringify({ ok: true, scene: step.scene });
      return Promise.resolve({ status: "completed", envelopeJson, stdout, durationMs: 1 });
    },
  };
  return { port, requests };
}
