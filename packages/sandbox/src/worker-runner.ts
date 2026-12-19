import {
  DEFAULT_LIMITS,
  MAX_SETUP_BYTES,
  resolveAllowedModules,
  resolveLimits,
  utf8ByteLength,
} from "./config.js";
import { exchangeWithWorker, sandboxResultFailure } from "./exchange.js";
import {
  DEFAULT_PYODIDE_INDEX_URL,
  type PyodideSandboxOptions,
  type SandboxWorkerLike,
} from "./options.js";
import {
  type SandboxLimits,
  type SandboxRequest,
  type SandboxResult,
  type SandboxRunner,
} from "./types.js";

function defaultWorkerFactory(): SandboxWorkerLike {
  return new Worker(new URL("./pyodide-worker.js", import.meta.url), { type: "module" });
}

export class PyodideSandboxRunner implements SandboxRunner {
  readonly #indexURL: string;
  readonly #allowedModules: readonly string[] | null;
  readonly #baseLimits: SandboxLimits;
  readonly #freshWorkerPerRun: boolean;
  readonly #workerFactory: () => SandboxWorkerLike;
  #worker: SandboxWorkerLike | null = null;
  #queue: Promise<unknown> = Promise.resolve();
  #nextId = 1;
  #disposed = false;
  #cancelActive: (() => void) | null = null;

  constructor(options: PyodideSandboxOptions = {}) {
    this.#indexURL = options.indexURL ?? DEFAULT_PYODIDE_INDEX_URL;
    this.#allowedModules = resolveAllowedModules(options.allowedModules);
    this.#baseLimits = resolveLimits(DEFAULT_LIMITS, options.limits) ?? DEFAULT_LIMITS;
    this.#freshWorkerPerRun = options.freshWorkerPerRun ?? true;
    this.#workerFactory = options.workerFactory ?? defaultWorkerFactory;
  }

  run(request: SandboxRequest): Promise<SandboxResult> {
    const result = this.#queue.then(() => this.#runOnce(request));
    // Serialize runs: one interpreter at a time bounds memory and CPU.
    this.#queue = result.catch(() => undefined);
    return result;
  }

  dispose(): void {
    this.#disposed = true;
    this.#cancelActive?.();
    this.#worker?.terminate();
    this.#worker = null;
  }

  async #runOnce(request: SandboxRequest): Promise<SandboxResult> {
    if (this.#disposed)
      return sandboxResultFailure("disposed", "Sandbox runner has been disposed.");
    if (this.#allowedModules === null) {
      return sandboxResultFailure(
        "invalid_request",
        "Configured allowedModules contains a denied module.",
      );
    }
    const limits = resolveLimits(this.#baseLimits, request.limits);
    if (limits === null || typeof request.code !== "string") {
      return sandboxResultFailure(
        "invalid_request",
        "Sandbox request limits must be positive numbers.",
      );
    }
    if (utf8ByteLength(request.code) > limits.maxCodeBytes) {
      return sandboxResultFailure("code_too_large", "Python source exceeded the size cap.");
    }
    if (
      request.setupCode !== undefined &&
      utf8ByteLength(request.setupCode) > MAX_SETUP_BYTES
    ) {
      return sandboxResultFailure("code_too_large", "Sandbox setup source exceeded the size cap.");
    }
    const worker = this.#worker ?? this.#spawn();
    if (worker === null)
      return sandboxResultFailure("worker_failed", "Could not start the sandbox worker.");
    try {
      return await exchangeWithWorker(
        worker,
        {
          type: "run",
          id: this.#nextId++,
          code: request.code,
          setupCode: request.setupCode ?? null,
          limits,
          allowedModules: this.#allowedModules,
          indexURL: this.#indexURL,
        },
        (w) => this.#kill(w),
        (cancel) => {
          this.#cancelActive = cancel;
        },
      );
    } finally {
      this.#cancelActive = null;
      if (this.#freshWorkerPerRun && this.#worker === worker) {
        worker.terminate();
        this.#worker = null;
      }
    }
  }

  #spawn(): SandboxWorkerLike | null {
    try {
      this.#worker = this.#workerFactory();
      return this.#worker;
    } catch {
      return null;
    }
  }

  #kill(worker: SandboxWorkerLike): void {
    worker.terminate();
    if (this.#worker === worker) this.#worker = null;
  }
}

export function createPyodideSandboxRunner(options: PyodideSandboxOptions = {}): SandboxRunner {
  return new PyodideSandboxRunner(options);
}
