/**
 * Manim-shim tunables. Every cap/timeout shaping the Python escape
 * hatch lives here (config, not magic literals in logic).
 */
export const MANIM_SHIM_CONFIG = {
  /** Shim API version; bump when the supported subset changes shape. */
  shimVersion: 1,
  /** Upper bound on LLM/user Python code length, chars. */
  maxCodeChars: 20_000,
  /** Default wall-clock budget handed to the sandbox port, ms. */
  defaultTimeoutMs: 10_000,
  /** Upper bound on the shim envelope JSON a runner may return, bytes. */
  maxEnvelopeBytes: 512_000,
  /** Stdout/stderr excerpt kept for UI/repair messages, chars. */
  maxStdoutChars: 4_000,
} as const;
