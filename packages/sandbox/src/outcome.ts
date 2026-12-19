import { validateScene } from "@manimize/ir";
import { utf8ByteLength } from "./config.js";
import type { ExecuteOutcome } from "./execute.js";
import { sandboxFailure, type SandboxLimits, type SandboxResult } from "./types.js";

/** Map a worker outcome to the public result, validating IR on the host. */
export function outcomeToResult(
  outcome: ExecuteOutcome,
  limits: SandboxLimits,
  durationMs: number,
): SandboxResult {
  const base = { stdout: outcome.stdout, stderr: outcome.stderr, durationMs };
  if (utf8ByteLength(outcome.stdout) + utf8ByteLength(outcome.stderr) > limits.maxOutputBytes) {
    return {
      ok: false,
      ...base,
      error: sandboxFailure("output_too_large", "Python output exceeded the size cap."),
    };
  }
  switch (outcome.status) {
    case "setup_error":
      return {
        ok: false,
        ...base,
        error: sandboxFailure(
          "setup_failed",
          `Trusted sandbox setup raised ${outcome.errorType ?? "an error"}.`,
          outcome.traceback !== null ? { traceback: outcome.traceback } : undefined,
        ),
      };
    case "python_error":
      return {
        ok: false,
        ...base,
        error: sandboxFailure(
          "python_error",
          `Python raised ${outcome.errorType ?? "an error"}.`,
          outcome.traceback !== null ? { traceback: outcome.traceback } : undefined,
        ),
      };
    case "no_scene_emitted":
      return {
        ok: false,
        ...base,
        error: sandboxFailure(
          "no_scene_emitted",
          "Python finished without calling emit_scene(ir_dict).",
        ),
      };
    case "multiple_scenes_emitted":
      return {
        ok: false,
        ...base,
        error: sandboxFailure(
          "multiple_scenes_emitted",
          "emit_scene may be called exactly once per run.",
        ),
      };
    case "emitted_too_large":
      return {
        ok: false,
        ...base,
        error: sandboxFailure("emitted_too_large", "Emitted scene IR exceeded the size cap."),
      };
    case "output_too_large":
      return {
        ok: false,
        ...base,
        error: sandboxFailure("output_too_large", "Python output exceeded the size cap."),
      };
    case "ok":
      return validateEmitted(outcome, limits, base);
  }
}

function validateEmitted(
  outcome: ExecuteOutcome,
  limits: SandboxLimits,
  base: { stdout: string; stderr: string; durationMs: number },
): SandboxResult {
  if (outcome.emittedJson === null) {
    return {
      ok: false,
      ...base,
      error: sandboxFailure("no_scene_emitted", "Python emitted no scene IR."),
    };
  }
  if (utf8ByteLength(outcome.emittedJson) > limits.maxEmittedBytes) {
    return {
      ok: false,
      ...base,
      error: sandboxFailure("emitted_too_large", "Emitted scene IR exceeded the size cap."),
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(outcome.emittedJson);
  } catch {
    return {
      ok: false,
      ...base,
      error: sandboxFailure("invalid_scene", "Emitted scene IR was not valid JSON."),
    };
  }
  const validated = validateScene(parsed);
  if (!validated.ok) {
    return {
      ok: false,
      ...base,
      error: sandboxFailure("invalid_scene", "Emitted scene IR failed validation.", {
        issues: validated.error.issues,
      }),
    };
  }
  return { ok: true, scene: validated.scene, emittedJson: outcome.emittedJson, ...base };
}
