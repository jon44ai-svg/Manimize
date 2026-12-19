import type { ProviderConfig, TokenUsage } from "../types.js";
import { numberField, recordField, type JsonRecord } from "./json.js";

/** Usage request/parse policy shared by the dialects (docs/PROVIDERS.md). */

export function tokenUsage(
  inputTokens: number | null,
  outputTokens: number | null,
  costUsd: number | null,
  reasoningTokens: number | null,
): TokenUsage {
  return { inputTokens, outputTokens, costUsd, reasoningTokens };
}

export const EMPTY_USAGE: TokenUsage = tokenUsage(null, null, null, null);

/** Anthropic reports cache tokens beside (not inside) input_tokens, so the
 * true input total is their sum. Only added when a base input count is
 * present: a streaming message_delta usage carrying cache fields without
 * input_tokens must not override the message_start total with a partial. */
function inputTokensFrom(usage: JsonRecord): number | null {
  const base = numberField(usage, "input_tokens") ?? numberField(usage, "prompt_tokens");
  if (base === null) return null;
  const cacheCreation = numberField(usage, "cache_creation_input_tokens") ?? 0;
  const cacheRead = numberField(usage, "cache_read_input_tokens") ?? 0;
  return base + cacheCreation + cacheRead;
}

/** Reasoning share of output: chat nests it in completion_tokens_details,
 * Responses in output_tokens_details, some aggregators flatten it. */
function reasoningTokensFrom(usage: JsonRecord): number | null {
  const completionDetails = recordField(usage, "completion_tokens_details");
  const outputDetails = recordField(usage, "output_tokens_details");
  return (
    (completionDetails === null ? null : numberField(completionDetails, "reasoning_tokens")) ??
    (outputDetails === null ? null : numberField(outputDetails, "reasoning_tokens")) ??
    numberField(usage, "reasoning_tokens")
  );
}

/**
 * Usage from either naming family: prompt/completion or input/output.
 * costUsd is only the provider-reported `usage.cost` (OpenRouter);
 * absent fields stay null, never zero.
 */
export function usageFrom(usage: JsonRecord | null): TokenUsage {
  if (usage === null) return EMPTY_USAGE;
  return tokenUsage(
    inputTokensFrom(usage),
    numberField(usage, "output_tokens") ?? numberField(usage, "completion_tokens"),
    numberField(usage, "cost"),
    reasoningTokensFrom(usage),
  );
}

/** Later report wins per field (streaming usage arrives in pieces:
 * Anthropic input on message_start, output on message_delta). */
export function mergeUsage(base: TokenUsage, next: TokenUsage): TokenUsage {
  return tokenUsage(
    next.inputTokens ?? base.inputTokens,
    next.outputTokens ?? base.outputTokens,
    next.costUsd ?? base.costUsd,
    next.reasoningTokens ?? base.reasoningTokens,
  );
}

function addNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return a + b;
}

/** Sum across separate calls (empty-stream retry, repair loop). A field
 * reported by only one call keeps that value; reported by none stays null. */
export function sumUsage(total: TokenUsage, next: TokenUsage): TokenUsage {
  return tokenUsage(
    addNullable(total.inputTokens, next.inputTokens),
    addNullable(total.outputTokens, next.outputTokens),
    addNullable(total.costUsd, next.costUsd),
    addNullable(total.reasoningTokens, next.reasoningTokens),
  );
}

const OPENROUTER_PRESET_ID = "openrouter";
const OPENROUTER_HOST = "openrouter.ai";

/** OpenRouter usage accounting (incl. cost) is opt-in per request via
 * `"usage": {"include": true}`; stream_options.include_usage alone does
 * not turn it on (Jo's "Tokens: ? in · ? out", 2026-12-19). Detected by
 * preset id or host so custom configs pointing at OpenRouter count too. */
function isOpenRouterProvider(provider: ProviderConfig): boolean {
  if (provider.id === OPENROUTER_PRESET_ID) return true;
  try {
    const host = new URL(provider.baseUrl).hostname;
    return host === OPENROUTER_HOST || host.endsWith(`.${OPENROUTER_HOST}`);
  } catch {
    return false;
  }
}

export function openRouterUsageFields(provider: ProviderConfig): JsonRecord {
  return isOpenRouterProvider(provider) ? { usage: { include: true } } : {};
}
