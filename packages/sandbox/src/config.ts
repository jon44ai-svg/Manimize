import type { SandboxLimits } from "./types.js";

/** Jo-approved execution cap: 5s CPU/wall per run, hard ceiling. */
export const HARD_LIMITS: SandboxLimits = {
  timeoutMs: 5_000,
  loadTimeoutMs: 120_000,
  maxCodeBytes: 65_536,
  maxOutputBytes: 16_384,
  maxEmittedBytes: 1_048_576,
};

/** Byte cap for host-trusted setupCode (the manim shim is ~55KiB). */
export const MAX_SETUP_BYTES = 262_144;

export const DEFAULT_LIMITS: SandboxLimits = {
  timeoutMs: 5_000,
  loadTimeoutMs: 30_000,
  maxCodeBytes: 65_536,
  maxOutputBytes: 16_384,
  maxEmittedBytes: 1_048_576,
};

/**
 * Default-deny import allowlist. Modules are pre-imported by the trusted
 * prelude before the audit hook locks down `open`/`import`, so user code can
 * only ever receive these already-loaded module objects. Stream B (shim API)
 * may request additions; anything in DENIED_MODULES can never be added.
 */
export const DEFAULT_ALLOWED_MODULES: readonly string[] = [
  "array",
  "bisect",
  "cmath",
  "collections",
  "collections.abc",
  "colorsys",
  "copy",
  "dataclasses",
  "datetime",
  "decimal",
  "enum",
  "fractions",
  "functools",
  "heapq",
  "itertools",
  "json",
  "math",
  "numbers",
  "operator",
  "random",
  "re",
  "statistics",
  "string",
  "textwrap",
  "time",
  "typing",
];

/** Never importable, even if a host config asks: host/network/fs bridges. */
export const DENIED_MODULES: ReadonlySet<string> = new Set([
  "asyncio",
  "builtins",
  "code",
  "codeop",
  "ctypes",
  "ftplib",
  "gc",
  "http",
  "importlib",
  "inspect",
  "io",
  "js",
  "marshal",
  "multiprocessing",
  "os",
  "pathlib",
  "pickle",
  "pkgutil",
  "pty",
  "pyodide",
  "runpy",
  "shutil",
  "signal",
  "site",
  "socket",
  "ssl",
  "subprocess",
  "sys",
  "tempfile",
  "threading",
  "urllib",
  "webbrowser",
  "zipfile",
]);

const MODULE_NAME = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)*$/;

export function isDeniedModule(name: string): boolean {
  const root = name.split(".")[0] ?? name;
  return DENIED_MODULES.has(root) || DENIED_MODULES.has(name);
}

/**
 * Validate host-supplied extra modules. Returns the merged allowlist, or
 * null when any entry is malformed or denied (fail closed, never partial).
 */
export function resolveAllowedModules(
  extra: readonly string[] | undefined,
): readonly string[] | null {
  const merged = [...DEFAULT_ALLOWED_MODULES];
  for (const name of extra ?? []) {
    if (!MODULE_NAME.test(name) || isDeniedModule(name)) return null;
    if (!merged.includes(name)) merged.push(name);
  }
  return merged;
}

function clampLimit(value: number, hard: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(Math.floor(value), hard);
}

/**
 * Merge runner defaults with per-request tightening, clamped to hard caps.
 * Returns null on any non-positive/non-finite value (invalid request).
 */
export function resolveLimits(
  base: SandboxLimits,
  override: Partial<SandboxLimits> | undefined,
): SandboxLimits | null {
  const pick = (key: keyof SandboxLimits): number | null =>
    clampLimit(override?.[key] ?? base[key], HARD_LIMITS[key]);
  const timeoutMs = pick("timeoutMs");
  const loadTimeoutMs = pick("loadTimeoutMs");
  const maxCodeBytes = pick("maxCodeBytes");
  const maxOutputBytes = pick("maxOutputBytes");
  const maxEmittedBytes = pick("maxEmittedBytes");
  if (
    timeoutMs === null ||
    loadTimeoutMs === null ||
    maxCodeBytes === null ||
    maxOutputBytes === null ||
    maxEmittedBytes === null
  ) {
    return null;
  }
  return { timeoutMs, loadTimeoutMs, maxCodeBytes, maxOutputBytes, maxEmittedBytes };
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
