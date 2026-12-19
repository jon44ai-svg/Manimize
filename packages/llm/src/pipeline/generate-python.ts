import type { Scene } from "@manimize/ir";
import { formatPythonError, runPythonScene } from "@manimize/manim-shim";
import { PIPELINE_CONFIG } from "./config.js";
import { issue, type ExpressionChecker, type ValidationIssue } from "./envelope.js";
import type { GenerationEvent, GenerationInput, PythonTurnInfo } from "./generation-types.js";
import { sceneCapIssues } from "./scene-caps.js";

/**
 * Python envelope execution: code -> sandbox port -> validated scene.
 * Every failure becomes ValidationIssues so generate.ts feeds it into
 * the existing repair loop (the model sees the structured shim error,
 * alternatives included, and can fix the code or fall back to a scene
 * envelope). A missing runner is an issue too, never a hard failure.
 */

export type PythonEnvelopeOutcome =
  | { readonly ok: true; readonly scene: Scene; readonly info: PythonTurnInfo }
  | {
      readonly ok: false;
      readonly issues: readonly ValidationIssue[];
      readonly info: PythonTurnInfo;
    };

export async function runPythonEnvelope(
  input: GenerationInput,
  code: string,
  attempt: number,
  expressionChecker: ExpressionChecker | null,
): Promise<PythonEnvelopeOutcome> {
  const emit = (status: "running" | "ok" | "error", message: string | null): void => {
    const event: GenerationEvent = { type: "python", status, message, attempt };
    input.onEvent(event);
  };
  if (input.pythonSandbox === null) {
    const message =
      "python escape hatch is unavailable in this client (no sandbox runner); " +
      "reply with a scene or patch envelope instead";
    emit("error", message);
    return {
      ok: false,
      issues: [issue("python", "code", message)],
      info: { code, status: "unavailable", message, durationMs: null },
    };
  }
  emit("running", null);
  const result = await runPythonScene(input.pythonSandbox, code, {
    timeoutMs: PIPELINE_CONFIG.pythonTimeoutMs,
    signal: input.signal,
  });
  if (!result.ok) {
    const message = formatPythonError(result.error);
    emit("error", message);
    return {
      ok: false,
      issues: [issue("python", "code", message)],
      info: { code, status: "error", message, durationMs: result.durationMs },
    };
  }
  const caps = sceneCapIssues(result.scene, expressionChecker);
  if (caps.length > 0) {
    const message = caps.map((entry) => `${entry.path}: ${entry.message}`).join("; ");
    emit("error", message);
    return {
      ok: false,
      issues: caps,
      info: { code, status: "error", message, durationMs: result.durationMs },
    };
  }
  emit("ok", null);
  return {
    ok: true,
    scene: result.scene,
    info: { code, status: "ok", message: null, durationMs: result.durationMs },
  };
}
