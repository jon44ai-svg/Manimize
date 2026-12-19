import type { ProviderConfig, TokenUsage } from "../types.js";
import { envelopeJsonSchemaFor } from "./schema-json.js";

/** Abort composition, usage accounting and structured-mode selection. */

export interface ComposedSignal {
  readonly signal: AbortSignal;
  readonly timedOut: () => boolean;
  readonly cleanup: () => void;
}

/** One signal that fires on external cancel or after timeoutMs, whichever first. */
export function composeSignal(external: AbortSignal | null, timeoutMs: number): ComposedSignal {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = (): void => controller.abort();
  if (external !== null) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (external !== null) external.removeEventListener("abort", onExternalAbort);
    },
  };
}

export class GenerationAbortedError extends Error {
  constructor() {
    super("generation aborted");
    this.name = "GenerationAbortedError";
  }
}

/** Reject as soon as signal fires, even if the underlying work ignores it. */
export function raceAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new GenerationAbortedError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(new GenerationAbortedError());
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

function addNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return a + b;
}

/** Accumulated across repair/degradation calls; a field no call reported
 * stays null (never zero), cost sums only provider-reported costs. */
export function addUsage(total: TokenUsage, next: TokenUsage): TokenUsage {
  return {
    inputTokens: addNullable(total.inputTokens, next.inputTokens),
    outputTokens: addNullable(total.outputTokens, next.outputTokens),
    costUsd: addNullable(total.costUsd, next.costUsd),
    reasoningTokens: addNullable(total.reasoningTokens, next.reasoningTokens),
  };
}

/** Schema is only sent in modes that enforce it; prompt-only stays plain. */
export function structuredSchemaFor(
  provider: ProviderConfig,
  pythonEnabled: boolean,
): Readonly<Record<string, unknown>> | null {
  const mode = provider.capabilities.structuredOutput;
  return mode === "json-schema" || mode === "tool-use"
    ? envelopeJsonSchemaFor(pythonEnabled)
    : null;
}
