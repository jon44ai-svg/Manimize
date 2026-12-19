import {
  LlmError,
  STRUCTURED_MODES,
  type ChatRequest,
  type ChatResult,
  type ProviderConfig,
  type StructuredMode,
} from "../types.js";
import type { DialectComplete } from "./dialect.js";
import { attemptWithEmptyRetry } from "./empty-retry.js";

/**
 * Structured-output degradation policy (docs/PROVIDERS.md). Dialects send
 * exactly the mode they are given; this module owns when to step down,
 * when to stop, and what a client instance remembers. Each attempt also
 * gets the one empty-stream non-streaming retry (empty-retry.ts), in the
 * same mode, before any step down — so a turn is bounded by
 * ladder modes x 2 calls.
 */

/** One degradation step when a provider rejects the structured field:
 * json-schema -> json-object -> prompt-only; tool-use -> prompt-only.
 * Prompt-only still works because the pipeline parses fenced/raw JSON. */
function degradedMode(mode: StructuredMode): StructuredMode | null {
  if (mode === STRUCTURED_MODES.jsonSchema) return STRUCTURED_MODES.jsonObject;
  if (mode === STRUCTURED_MODES.jsonObject) return STRUCTURED_MODES.promptOnly;
  if (mode === STRUCTURED_MODES.toolUse) return STRUCTURED_MODES.promptOnly;
  return null;
}

/** Every mode tried for one turn, strongest first; bounds total attempts. */
function modeLadder(start: StructuredMode): readonly StructuredMode[] {
  const ladder: StructuredMode[] = [start];
  let next = degradedMode(start);
  while (next !== null) {
    ladder.push(next);
    next = degradedMode(next);
  }
  return ladder;
}

/** Statuses a provider uses to reject request parameters. Any 400/422
 * while a structured field is on the wire degrades, even a generic one:
 * aggregators (OpenRouter, 2026-12-19) wrap an upstream structured-output
 * rejection as "Provider returned error", indistinguishable by message
 * from an unrelated 400. The ladder bounds the cost (at most two extra
 * calls, e.g. for model-not-found, which then surfaces its own detailed
 * error); a dead turn costs more. Auth, rate-limit, 5xx, network and
 * abort failures are never retried this way. */
function isParameterRejection(error: unknown): error is LlmError {
  if (!(error instanceof LlmError)) return false;
  return error.code === "http" && (error.status === 400 || error.status === 422);
}

/** Learned-mode cache key. The configured mode is part of the key so an
 * explicit settings change is always honoured with a fresh attempt. */
function learnedModeKey(provider: ProviderConfig): string {
  return [
    provider.id,
    provider.baseUrl,
    provider.protocol,
    provider.model,
    provider.capabilities.structuredOutput,
  ].join("\n");
}

export async function completeWithDegradation(
  request: ChatRequest,
  dialect: DialectComplete,
  learnedModes: Map<string, StructuredMode>,
): Promise<ChatResult> {
  const configured = request.provider.capabilities.structuredOutput;
  // No schema on the wire means nothing structured to degrade.
  if (request.jsonSchema === null) return attemptWithEmptyRetry(request, configured, dialect);
  const ladder = modeLadder(configured);
  const key = learnedModeKey(request.provider);
  const learned = learnedModes.get(key);
  const learnedIndex = learned === undefined ? 0 : ladder.indexOf(learned);
  const modes = ladder.slice(learnedIndex === -1 ? 0 : learnedIndex);
  let mostDetailed: LlmError | null = null;
  for (const mode of modes) {
    let emittedDelta = false;
    const attempt: ChatRequest = {
      ...request,
      onTextDelta: (delta) => {
        emittedDelta = true;
        request.onTextDelta(delta);
      },
    };
    try {
      const result = await attemptWithEmptyRetry(attempt, mode, dialect);
      // Remember only a mode proven after a rejection, so later turns on
      // this client skip the failing call. In-memory only, by design.
      if (mostDetailed !== null) learnedModes.set(key, mode);
      return result;
    } catch (error) {
      // An HTTP rejection precedes any delta; the emittedDelta guard keeps
      // a mid-stream failure from ever duplicating streamed text.
      if (!isParameterRejection(error) || emittedDelta) throw error;
      if (mostDetailed === null || error.message.length > mostDetailed.message.length) {
        mostDetailed = error;
      }
    }
  }
  // Ladder exhausted: surface the most detailed rejection seen. The loop
  // always sets mostDetailed before falling through (modes is non-empty).
  if (mostDetailed !== null) throw mostDetailed;
  throw new LlmError("bad_response", `${request.provider.name} returned no completion.`);
}
