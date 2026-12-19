import { LlmError, type ChatRequest, type ChatResult, type StructuredMode } from "../types.js";
import type { DialectComplete } from "./dialect.js";
import {
  EmptyCompletionError,
  emptyAfterRetryError,
  emptyRetryFailedError,
} from "./empty-completion.js";
import { sumUsage } from "./usage.js";

/**
 * Empty-stream resilience (docs/PROVIDERS.md). Reasoning models sometimes
 * stream only thinking deltas and finish with no answer text (Jo,
 * 2026-12-19); the same request non-streaming usually returns the answer
 * whole. Policy: exactly one non-streaming retry, same structured mode,
 * only when the empty result arrived over SSE and no answer delta was
 * emitted (reasoning never emits, so nothing can duplicate). Never after
 * an abort — a cancelled turn stays cancelled. Usage and reasoning from
 * both calls are accumulated, since both were billed.
 */

function nonStreamingCopy(request: ChatRequest): ChatRequest {
  return {
    ...request,
    provider: {
      ...request.provider,
      capabilities: { ...request.provider.capabilities, streaming: false },
    },
  };
}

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
    if (!empty.streamed || request.signal.aborted) throw error;
    let retried: ChatResult;
    try {
      retried = await dialect(nonStreamingCopy(request), mode);
    } catch (retryError) {
      // An abort during the retry is the user's cancel, not a failure
      // to explain; surface it untouched.
      if (request.signal.aborted) throw retryError;
      if (retryError instanceof EmptyCompletionError) {
        throw emptyAfterRetryError(empty, retryError.empty);
      }
      if (retryError instanceof LlmError) throw emptyRetryFailedError(empty, retryError);
      throw retryError;
    }
    return {
      ...retried,
      reasoningText: joinReasoning(empty.reasoningText, retried.reasoningText),
      usage: sumUsage(empty.usage, retried.usage),
    };
  }
}
