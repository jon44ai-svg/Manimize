import { LlmError } from "../types.js";
import type { GenerationEnvelope } from "./envelope.js";
import { isTerminalState, type GenerationFsm, type GenerationFsmEvent } from "./fsm.js";
import { GenerationAbortedError } from "./generate-helpers.js";
import { firstDiagramScene, type Scene } from "@manimize/ir";
import type { GenerationInput, GenerationResult, PythonTurnInfo } from "./generation-types.js";

/** Envelope/error -> GenerationResult shaping for the orchestrator. */

export type ResultCore = Omit<
  GenerationResult,
  "usage" | "attempts" | "rawLastOutput" | "issues" | "autoFixes" | "budgetStop" | "state"
>;

export function resultFromEnvelope(
  envelope: GenerationEnvelope,
  pythonScene: Scene | null,
  python: PythonTurnInfo | null,
): ResultCore {
  if (envelope.kind === "scene") {
    return {
      kind: "scene",
      scene: envelope.scene,
      artifact: null,
      artifactOps: null,
      python,
      text: null,
      ops: null,
    };
  }
  if (envelope.kind === "artifact" || envelope.kind === "artifact-patch") {
    return {
      kind: envelope.kind,
      scene: firstDiagramScene(envelope.artifact),
      artifact: envelope.artifact,
      artifactOps: envelope.kind === "artifact-patch" ? envelope.ops : null,
      python: null,
      text: envelope.note,
      ops: null,
    };
  }
  if (envelope.kind === "patch") {
    return {
      kind: "patch",
      scene: envelope.scene,
      artifact: null,
      artifactOps: null,
      python: null,
      text: envelope.note,
      ops: envelope.ops,
    };
  }
  if (envelope.kind === "python") {
    return {
      kind: "python",
      scene: pythonScene,
      artifact: null,
      artifactOps: null,
      python,
      text: envelope.note,
      ops: null,
    };
  }
  return {
    kind: envelope.kind,
    scene: null,
    artifact: null,
    artifactOps: null,
    python,
    text: envelope.text,
    ops: null,
  };
}

export function errorResultCore(text: string, python: PythonTurnInfo | null): ResultCore {
  return { kind: "error", scene: null, artifact: null, artifactOps: null, python, text, ops: null };
}

export function finishFromError(
  error: unknown,
  input: GenerationInput,
  fsm: GenerationFsm,
  send: (event: GenerationFsmEvent) => void,
  finish: (partial: ResultCore) => GenerationResult,
): GenerationResult {
  if (isTerminalState(fsm.state)) throw error;
  const cancelled =
    (input.signal !== null && input.signal.aborted) ||
    (error instanceof LlmError && error.code === "aborted");
  if (cancelled) {
    send("cancel");
    return finish({
      kind: "cancelled",
      scene: null,
      artifact: null,
      artifactOps: null,
      python: null,
      text: "generation cancelled",
      ops: null,
    });
  }
  send("fail");
  const message =
    error instanceof GenerationAbortedError
      ? "generation timed out"
      : error instanceof Error
        ? error.message
        : String(error);
  return finish({
    kind: "error",
    scene: null,
    artifact: null,
    artifactOps: null,
    python: null,
    text: message,
    ops: null,
  });
}
