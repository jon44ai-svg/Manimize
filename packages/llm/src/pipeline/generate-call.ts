import { GENERATION_LIMITS } from "../config.js";
import { LlmError, type ChatMessage, type ReasoningSetting, type TokenUsage } from "../types.js";
import { PIPELINE_CONFIG } from "./config.js";
import type { AutoFix, ValidationIssue, ValidateOptions } from "./envelope.js";
import { addUsage, composeSignal, raceAbort, structuredSchemaFor } from "./generate-helpers.js";
import type { GenerationInput } from "./generation-types.js";
import { extractPartialScene } from "./partial.js";
import { ENVELOPE_SCHEMA_NAME } from "./schema-json.js";
import type { BudgetStop } from "./turn-budget.js";

/** One model call: streaming deltas, partial-scene emission, timeout/cancel. */

export interface RunState {
  attempts: number;
  usage: TokenUsage;
  rawLastOutput: string | null;
  issues: readonly ValidationIssue[];
  autoFixes: AutoFix[];
  budgetStop: BudgetStop | null;
  servedBy: string | null;
}

/** Per-attempt call shaping: compact repairs send no schema, a
 * finish=length retry enlarges the output cap and excludes reasoning,
 * and the turn budget caps the request timeout. */
export interface CallOptions {
  readonly messages: readonly ChatMessage[];
  readonly attempt: number;
  readonly sendSchema: boolean;
  readonly maxOutputTokens: number;
  readonly reasoning: ReasoningSetting;
  readonly timeoutMs: number;
}

export interface CallOutcome {
  readonly text: string;
  readonly finishReason: string | null;
}

export async function callModel(
  input: GenerationInput,
  options: CallOptions,
  run: RunState,
  validateOptions: ValidateOptions,
): Promise<CallOutcome> {
  const composed = composeSignal(input.signal, options.timeoutMs);
  let accumulated = "";
  let lastPartialAt = 0;
  let lastPartialJson = "";
  try {
    const result = await raceAbort(
      input.llm.complete({
        provider: input.provider,
        apiKey: input.apiKey,
        messages: options.messages,
        maxOutputTokens: options.maxOutputTokens,
        reasoning: options.reasoning,
        jsonSchema: options.sendSchema
          ? structuredSchemaFor(input.provider, input.pythonSandbox !== null)
          : null,
        schemaName: ENVELOPE_SCHEMA_NAME,
        signal: composed.signal,
        fetchFn: input.fetchFn,
        onTextDelta: (delta) => {
          accumulated += delta;
          input.onEvent({ type: "delta", text: delta, attempt: options.attempt });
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
                input.onEvent({ type: "partial-scene", scene, attempt: options.attempt });
              }
            }
          }
        },
      }),
      composed.signal,
    );
    run.attempts += 1;
    run.rawLastOutput = result.text;
    run.servedBy = result.servedBy ?? run.servedBy;
    run.usage = addUsage(run.usage, result.usage);
    input.onEvent({ type: "usage", usage: run.usage, attempt: options.attempt });
    return { text: result.text, finishReason: result.finishReason };
  } catch (error) {
    run.attempts += 1;
    if (accumulated !== "") run.rawLastOutput = accumulated;
    // Failed calls still bill: count provider-reported usage carried on
    // the error (empty/length completions) instead of showing "?".
    if (error instanceof LlmError && error.usage !== null) {
      run.usage = addUsage(run.usage, error.usage);
      input.onEvent({ type: "usage", usage: run.usage, attempt: options.attempt });
    }
    if (composed.timedOut() && !(input.signal !== null && input.signal.aborted)) {
      throw new LlmError(
        "timeout",
        `generation request timed out after ${Math.round(options.timeoutMs / 1000)}s`,
      );
    }
    throw error;
  } finally {
    composed.cleanup();
  }
}

export function requestTimeoutFor(input: GenerationInput, remainingBudgetMs: number): number {
  const configured = input.timeoutMs ?? GENERATION_LIMITS.requestTimeoutMs;
  return Math.max(1, Math.min(configured, remainingBudgetMs));
}
