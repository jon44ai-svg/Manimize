import { defaultReliabilityStore } from "../reliability-default.js";
import { MODEL_OUTCOMES, type ModelOutcome } from "../reliability-types.js";
import { LlmError } from "../types.js";
import type { GenerationInput, GenerationResult } from "./generation-types.js";

/**
 * Record one finished turn in the learned-reliability store so the model
 * selector can warn about models that keep failing structured output.
 * Cancelled turns and pre-call refusals record nothing.
 */
export function recordTurnOutcome(
  input: GenerationInput,
  result: GenerationResult,
  error: unknown,
): void {
  if (result.kind === "cancelled" || result.attempts === 0) return;
  const store =
    input.reliabilityStore === undefined ? defaultReliabilityStore() : input.reliabilityStore;
  if (store === null) return;
  let outcome: ModelOutcome = MODEL_OUTCOMES.success;
  if (result.kind === "error") {
    if (result.budgetStop !== null) outcome = MODEL_OUTCOMES.budgetStop;
    else if (result.issues.length > 0) outcome = MODEL_OUTCOMES.invalidOutput;
    else if (
      error instanceof LlmError &&
      /finish reason: (length|max_tokens)/.test(error.message)
    ) {
      outcome = MODEL_OUTCOMES.length;
    } else if (error instanceof LlmError && error.message.includes("no completion text")) {
      outcome = MODEL_OUTCOMES.empty;
    } else outcome = MODEL_OUTCOMES.providerError;
  }
  store.record({ provider: input.provider, outcome });
}
