import { executeInPyodide, type SandboxPyodide } from "./execute.js";
import {
  isSandboxWorkerRequest,
  type SandboxWorkerRequest,
  type SandboxWorkerResponse,
} from "./protocol.js";

/**
 * Sandbox worker entry. Pyodide is lazy-loaded via dynamic import on the
 * first run only — nothing here is in the main bundle path until Python
 * execution is requested. After load, network/worker globals are deleted
 * so even a hypothetical JS escape from Python finds no fetch/XHR/socket
 * surface. The `js` module is bound to an empty object (jsglobals), the
 * environment is empty, and no host filesystem is ever mounted (MEMFS).
 */
interface WorkerScope {
  postMessage(message: SandboxWorkerResponse): void;
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
}

function isWorkerScope(value: unknown): value is WorkerScope {
  return (
    typeof value === "object" &&
    value !== null &&
    "postMessage" in value &&
    "addEventListener" in value
  );
}

const NETWORK_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "importScripts",
  "Worker",
  "SharedWorker",
  "BroadcastChannel",
  "RTCPeerConnection",
  "caches",
  "indexedDB",
] as const;

function lockdownWorkerGlobals(): void {
  for (const name of NETWORK_GLOBALS) {
    try {
      Reflect.deleteProperty(globalThis, name);
      if (name in globalThis) {
        Object.defineProperty(globalThis, name, { value: undefined, writable: false });
      }
    } catch {
      // Best effort: some globals are non-configurable in some engines.
      // The Python-side restrictions and empty jsglobals still apply.
    }
  }
  try {
    Object.defineProperty(navigator, "sendBeacon", { value: undefined, writable: false });
  } catch {
    // navigator may be absent or frozen; ignore.
  }
}

let pyodidePromise: Promise<SandboxPyodide> | null = null;

function loadPyodideOnce(indexURL: string): Promise<SandboxPyodide> {
  if (pyodidePromise !== null) return pyodidePromise;
  const loading = (async (): Promise<SandboxPyodide> => {
    const { loadPyodide } = await import("pyodide");
    const pyodide = await loadPyodide({
      indexURL,
      jsglobals: Object.create(null),
      env: { HOME: "/nonexistent", PYTHONDONTWRITEBYTECODE: "1" },
      fullStdLib: false,
    });
    lockdownWorkerGlobals();
    return pyodide;
  })();
  pyodidePromise = loading;
  return loading;
}

async function handleRun(scope: WorkerScope, request: SandboxWorkerRequest): Promise<void> {
  let pyodide: SandboxPyodide;
  try {
    pyodide = await loadPyodideOnce(request.indexURL);
  } catch (error) {
    pyodidePromise = null;
    scope.postMessage({
      type: "load_error",
      id: request.id,
      message: error instanceof Error ? error.message : String(error),
    });
    return;
  }
  scope.postMessage({ type: "loaded", id: request.id });
  try {
    const outcome = executeInPyodide(pyodide, {
      code: request.code,
      setupCode: request.setupCode,
      allowedModules: request.allowedModules,
      limits: request.limits,
    });
    scope.postMessage({ type: "result", id: request.id, outcome });
  } catch (error) {
    scope.postMessage({
      type: "worker_error",
      id: request.id,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

const scope: unknown = globalThis;
if (!isWorkerScope(scope)) throw new Error("pyodide-worker must run in a Web Worker");
scope.addEventListener("message", (event) => {
  if (!isSandboxWorkerRequest(event.data)) return;
  void handleRun(scope, event.data);
});
