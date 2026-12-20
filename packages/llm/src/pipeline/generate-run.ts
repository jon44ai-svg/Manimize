import type { RunState } from "./generate-call.js";
import { recordTurnOutcome } from "./generate-reliability.js";
import type { ResultCore } from "./generate-result.js";
import type { GenerationFsm, GenerationFsmEvent } from "./fsm.js";
import type { GenerationInput, GenerationResult } from "./generation-types.js";

/**
 * Per-turn run state plus the finish/send plumbing: every terminal
 * outcome is shaped into a GenerationResult, recorded for model
 * reliability, and mirrored by exactly one done|error event.
 */
export interface GenerationRun {
  readonly run: RunState;
  readonly send: (event: GenerationFsmEvent) => void;
  readonly finish: (partial: ResultCore, error?: unknown) => GenerationResult;
}

export function createGenerationRun(input: GenerationInput, fsm: GenerationFsm): GenerationRun {
  const run: RunState = {
    attempts: 0,
    usage: { inputTokens: null, outputTokens: null, costUsd: null, reasoningTokens: null },
    rawLastOutput: null,
    issues: [],
    autoFixes: [],
    budgetStop: null,
    servedBy: null,
  };
  const send = (event: GenerationFsmEvent): void => {
    input.onEvent({ type: "status", state: fsm.send(event) });
  };
  const finish = (partial: ResultCore, error: unknown = null): GenerationResult => {
    const result: GenerationResult = {
      ...partial,
      usage: run.usage,
      attempts: run.attempts,
      rawLastOutput: run.rawLastOutput,
      issues: run.issues,
      autoFixes: run.autoFixes,
      budgetStop: run.budgetStop,
      servedBy: run.servedBy,
      state: fsm.state,
    };
    recordTurnOutcome(input, result, error);
    if (result.kind === "error" || result.kind === "cancelled") {
      input.onEvent({ type: "error", code: result.kind, message: result.text ?? result.kind });
    } else {
      input.onEvent({ type: "done", result });
    }
    return result;
  };
  return { run, send, finish };
}
