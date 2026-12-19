import { GENERATION_LIMITS } from "../config.js";
import { LlmError, type ChatMessage } from "../types.js";
import { PIPELINE_CONFIG } from "./config.js";
import type { ValidationIssue, ValidateOptions } from "./envelope.js";
import { addUsage, composeSignal, raceAbort, structuredSchemaFor } from "./generate-helpers.js";
import type { GenerationInput } from "./generation-types.js";
import { extractPartialScene } from "./partial.js";
import { ENVELOPE_SCHEMA_NAME } from "./schema-json.js";
import type { TokenUsage } from "../types.js";

/** One model call: streaming deltas, partial-scene emission, timeout/cancel. */

export interface RunState {
  attempts: number;
  usage: TokenUsage;
  rawLastOutput: string | null;
  issues: readonly ValidationIssue[];
}

export async function callModel(
  input: GenerationInput,
  messages: readonly ChatMessage[],
  attempt: number,
  run: RunState,
  validateOptions: ValidateOptions,
): Promise<string> {
  const composed = composeSignal(
    input.signal,
    input.timeoutMs ?? GENERATION_LIMITS.requestTimeoutMs,
  );
  let accumulated = "";
  let lastPartialAt = 0;
  let lastPartialJson = "";
  try {
    const result = await raceAbort(
      input.llm.complete({
        provider: input.provider,
        apiKey: input.apiKey,
        messages,
        maxOutputTokens: GENERATION_LIMITS.maxOutputTokens,
        jsonSchema: structuredSchemaFor(input.provider, input.pythonSandbox !== null),
        schemaName: ENVELOPE_SCHEMA_NAME,
        signal: composed.signal,
        fetchFn: input.fetchFn,
        onTextDelta: (delta) => {
          accumulated += delta;
          input.onEvent({ type: "delta", text: delta, attempt });
          const now = Date.now();
          if (
            accumulated.length >= PIPELINE_CONFIG.partialMinChars &&
            now - lastPartialAt >= PIPELINE_CONFIG.partialMinIntervalMs
          ) {
            lastPartialAt = now;
            const scene = extractPartialScene(accumulated, validateOptions);
            if (scene !== null) {
              const json = JSON.stringify(scene);
              if (json !== lastPartialJson) {
                lastPartialJson = json;
                input.onEvent({ type: "partial-scene", scene, attempt });
              }
            }
          }
        },
      }),
      composed.signal,
    );
    run.attempts += 1;
    run.rawLastOutput = result.text;
    run.usage = addUsage(run.usage, result.usage);
    input.onEvent({ type: "usage", usage: run.usage, attempt });
    return result.text;
  } catch (error) {
    run.attempts += 1;
    if (accumulated !== "") run.rawLastOutput = accumulated;
    if (composed.timedOut() && !(input.signal !== null && input.signal.aborted)) {
      throw new LlmError("timeout", "generation request timed out");
    }
    throw error;
  } finally {
    composed.cleanup();
  }
}
