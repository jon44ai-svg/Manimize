import { LlmError, type ChatRequest, type ChatResult, type StructuredMode } from "../types.js";
import type { DialectComplete } from "./dialect.js";
import {
  EmptyCompletionError,
  emptyAfterRetryError,
  emptyRetryFailedError,
} from "./empty-completion.js";
import { isLengthFinish, lengthRetryRequest } from "./reasoning.js";
import { sumUsage } from "./usage.js";

/**
 * Empty-completion resilience. Reasoning models sometimes stream only
 * thinking deltas and finish with no answer text (Jo, 2026-12-19), or
 * spend the whole output budget reasoning and finish=length empty
 * (meta/muse, 2026-12-20). Policy: exactly one retry, same structured
 * mode, when the empty result arrived over SSE or ended at the output
 * cap, and no answer delta was emitted (reasoning never emits, so
 * nothing can duplicate). The retry is never identical: non-streaming,
 * reasoning excluded/minimized, larger output budget
 * (reasoning.lengthRetryRequest). Never after an abort. Usage and
 * reasoning from both calls accumulate — both were billed — including
 * on the final error, so failed turns still count their tokens/cost.
 */

function joinReasoning(first: string, second: string): string {
  if (first === "" || second === "" || first === second) return first || second;
  return `${first}\n${second}`;
}

export async function attemptWithEmptyRetry(
  request: ChatRequest,
  mode: StructuredMode,
  dialect: DialectComplete,
): Promise<ChatResult> {
  try {
    return await dialect(request, mode);
  } catch (error) {
    if (!(error instanceof EmptyCompletionError)) throw error;
    const empty = error.empty;
    const retryable = empty.streamed || isLengthFinish(empty.finishReason);
    if (!retryable || request.signal.aborted) throw error;
    let retried: ChatResult;
    try {
      retried = await dialect(lengthRetryRequest(request), mode);
    } catch (retryError) {
      // An abort during the retry is the user's cancel, not a failure
      // to explain; surface it untouched.
      if (request.signal.aborted) throw retryError;
      if (retryError instanceof EmptyCompletionError) {
        throw emptyAfterRetryError(
          empty,
          retryError.empty,
          sumUsage(empty.usage, retryError.empty.usage),
        );
      }
      if (retryError instanceof LlmError) {
        throw emptyRetryFailedError(
          empty,
          retryError,
          retryError.usage === null ? empty.usage : sumUsage(empty.usage, retryError.usage),
        );
      }
      throw retryError;
    }
    return {
      ...retried,
      reasoningText: joinReasoning(empty.reasoningText, retried.reasoningText),
      usage: sumUsage(empty.usage, retried.usage),
    };
  }
}
