import type { SandboxWorkerRequest } from "./protocol.js";
import type { SandboxLimits } from "./types.js";

/** Structural slice of Worker the runner needs; fakes implement this in tests. */
export interface SandboxWorkerLike {
  postMessage(message: SandboxWorkerRequest): void;
  terminate(): void;
  addEventListener(
    type: "message" | "error",
    listener: (event: { data?: unknown; message?: string }) => void,
  ): void;
  removeEventListener(
    type: "message" | "error",
    listener: (event: { data?: unknown; message?: string }) => void,
  ): void;
}

export interface PyodideSandboxOptions {
  /**
   * Where Pyodide assets are served from. Default is the pinned CDN build
   * (lazy-loaded only when Python runs; offline limitation documented in
   * docs/SANDBOXING.md). Pass a self-hosted path (see the copy-assets
   * script) for offline/Pages honesty.
   */
  readonly indexURL?: string;
  /** Extra importable modules; denied/malformed entries fail closed. */
  readonly allowedModules?: readonly string[];
  readonly limits?: Partial<SandboxLimits>;
  /**
   * Default true: a fresh worker (and interpreter) per run, terminated
   * afterwards, so no state can leak between runs. Set false to reuse one
   * worker for lower latency; it is still terminated and respawned after
   * any timeout, crash, or load failure.
   */
  readonly freshWorkerPerRun?: boolean;
  /** Injection seam for tests; defaults to the bundled module worker. */
  readonly workerFactory?: () => SandboxWorkerLike;
}

/** Exact pinned version; must match the pyodide dependency in package.json. */
export const PYODIDE_VERSION = "0.29.5";
export const DEFAULT_PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
