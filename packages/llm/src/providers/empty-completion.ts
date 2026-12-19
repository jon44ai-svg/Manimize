import { LlmError, type TokenUsage } from "../types.js";

/**
 * A completion that ended with no completion text (reasoning-only streams
 * from thinking models are the live case, Jo 2026-12-19). Dialects throw
 * this instead of a bare LlmError so the client layer can decide on the
 * one non-streaming retry and still explain the failure — finish reason
 * and reasoning volume — if the retry also comes back empty. It extends
 * LlmError (code bad_response) so it stays informative if it ever escapes
 * the retry layer. Reasoning text itself is carried for ChatResult
 * accumulation, never quoted into the message.
 */
export interface EmptyCompletion {
  readonly providerName: string;
  /** True when the empty result arrived over SSE; only those retry. */
  readonly streamed: boolean;
  readonly finishReason: string | null;
  readonly reasoningText: string;
  readonly usage: TokenUsage;
  readonly model: string;
}

function describeEmpty(empty: EmptyCompletion): string {
  const verb = empty.streamed ? "streamed" : "returned";
  const finish =
    empty.finishReason === null
      ? "finish reason not reported"
      : `finish reason: ${empty.finishReason}`;
  const reasoning =
    empty.reasoningText === ""
      ? "no reasoning text either"
      : `reasoning-only output (${empty.reasoningText.length} chars of reasoning, no answer text)`;
  return `${empty.providerName} ${verb} no completion text (${finish}; ${reasoning})`;
}

export class EmptyCompletionError extends LlmError {
  readonly empty: EmptyCompletion;
  constructor(empty: EmptyCompletion) {
    super("bad_response", `${describeEmpty(empty)}.`);
    this.name = "EmptyCompletionError";
    this.empty = empty;
  }
}

/** Final error after the non-streaming retry also came back empty. */
export function emptyAfterRetryError(
  streamed: EmptyCompletion,
  retried: EmptyCompletion,
): LlmError {
  return new LlmError(
    "bad_response",
    `${describeEmpty(streamed)}; the automatic non-streaming retry also ` +
      `returned no completion text (finish reason: ${retried.finishReason ?? "not reported"}; ` +
      `${retried.reasoningText.length} chars of reasoning). ` +
      `The model may be spending its whole output budget on reasoning — ` +
      `try another model or a shorter prompt.`,
  );
}

/** Retry failed with a provider error: keep its code/status (the
 * degradation ladder still needs a 400/422 to step down on) and prepend
 * why a retry happened at all. The provider detail inside is already
 * sanitized by the HTTP layer. */
export function emptyRetryFailedError(streamed: EmptyCompletion, failure: LlmError): LlmError {
  return new LlmError(
    failure.code,
    `${describeEmpty(streamed)}; the automatic non-streaming retry failed: ${failure.message}`,
    failure.status,
  );
}
