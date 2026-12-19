import { outcomeToResult } from "./outcome.js";
import type { SandboxWorkerLike } from "./options.js";
import {
  isSandboxWorkerResponse,
  outcomeFromResponse,
  type SandboxWorkerRequest,
} from "./protocol.js";
import { sandboxFailure, type SandboxErrorCode, type SandboxResult } from "./types.js";

export function sandboxResultFailure(
  code: SandboxErrorCode,
  message: string,
  durationMs = 0,
): SandboxResult {
  return { ok: false, error: sandboxFailure(code, message), stdout: "", stderr: "", durationMs };
}

/**
 * One request/response exchange with a worker. Two timers: load (until the
 * worker reports the interpreter ready) then the hard execution cap. Either
 * firing terminates the worker — Python cannot be interrupted cooperatively
 * reliably, so kill-and-respawn is the enforcement mechanism.
 */
export function exchangeWithWorker(
  worker: SandboxWorkerLike,
  request: SandboxWorkerRequest,
  kill: (worker: SandboxWorkerLike) => void,
  registerCancel: (cancel: () => void) => void,
): Promise<SandboxResult> {
  const { limits } = request;
  return new Promise((resolve) => {
    let loadedAt: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (result: SandboxResult, terminate: boolean): void => {
      if (timer !== undefined) clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      if (terminate) kill(worker);
      resolve(result);
    };
    const armTimer = (ms: number, code: SandboxErrorCode, message: string): void => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(
        () => finish(sandboxResultFailure(code, message, limits.timeoutMs), true),
        ms,
      );
    };
    const onError = (event: { message?: string }): void =>
      finish(
        sandboxResultFailure("worker_failed", event.message ?? "Sandbox worker crashed."),
        true,
      );
    const onMessage = (event: { data?: unknown }): void => {
      const data = event.data;
      if (!isSandboxWorkerResponse(data) || data.id !== request.id) return;
      if (data.type === "loaded") {
        loadedAt = performance.now();
        armTimer(limits.timeoutMs, "timeout", "Python exceeded the execution time cap.");
        return;
      }
      const durationMs = loadedAt === null ? 0 : Math.round(performance.now() - loadedAt);
      if (data.type === "load_error") {
        finish(sandboxResultFailure("load_failed", data.message), true);
      } else if (data.type === "worker_error") {
        finish(sandboxResultFailure("worker_failed", data.message, durationMs), true);
      } else {
        const outcome = outcomeFromResponse(data.outcome);
        finish(
          outcome === null
            ? sandboxResultFailure("worker_failed", "Sandbox worker returned a malformed outcome.")
            : outcomeToResult(outcome, limits, durationMs),
          false,
        );
      }
    };
    registerCancel(() =>
      finish(sandboxResultFailure("disposed", "Sandbox runner has been disposed."), true),
    );
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    armTimer(limits.loadTimeoutMs, "load_timeout", "Pyodide failed to load in time.");
    worker.postMessage(request);
  });
}
