import { GENERATION_LIMITS, REASONING_DEFAULTS } from "../config.js";
import {
  PROTOCOLS,
  REASONING_EFFORTS,
  type ChatRequest,
  type ProviderConfig,
  type ReasoningSetting,
} from "../types.js";
import type { JsonRecord } from "./json.js";

/**
 * Reasoning policy per provider/model. Structured scene JSON needs little
 * chain-of-thought, and unbounded reasoning produced Jo's empty
 * finish=length turns (meta/muse, 2026-12-20), so the default is low
 * effort with reasoning text excluded, plus output-token headroom.
 * Wire fields are sent only where known accepted: OpenRouter's
 * `reasoning: {effort, exclude}` object, and effort fields for models
 * whose ids mark them as reasoning models on the OpenAI protocols.
 * Anthropic thinking is opt-in and stays off; unknown compatible
 * endpoints get no reasoning field rather than a 400.
 */

const OPENROUTER_PRESET_ID = "openrouter";
const OPENROUTER_HOST = "openrouter.ai";

/** Model-id markers for reasoning models that accept an effort field. */
const REASONING_MODEL_PATTERN =
  /(^|[/_-])(o1|o3|o4|gpt-5|deepseek-r1|deepseek-v4|qwq|thinking|reasoning|magistral|grok-4)/i;

export function isOpenRouterProvider(provider: ProviderConfig): boolean {
  if (provider.id === OPENROUTER_PRESET_ID) return true;
  try {
    const host = new URL(provider.baseUrl).hostname;
    return host === OPENROUTER_HOST || host.endsWith(`.${OPENROUTER_HOST}`);
  } catch {
    return false;
  }
}

export function isReasoningModel(model: string): boolean {
  return REASONING_MODEL_PATTERN.test(model);
}

/** Default reasoning setting for scene generation on this provider/model. */
export function resolveReasoning(provider: ProviderConfig): ReasoningSetting {
  // Anthropic extended thinking is opt-in; scene generation leaves it off.
  if (provider.protocol === PROTOCOLS.anthropicMessages) {
    return { effort: REASONING_EFFORTS.none, exclude: true };
  }
  return { effort: REASONING_DEFAULTS.effort, exclude: REASONING_DEFAULTS.exclude };
}

/**
 * Output cap for a call: reasoning models (and OpenRouter, where any
 * model may reason) get headroom so reasoning tokens cannot eat the
 * whole scene-JSON budget and finish=length with no answer.
 */
export function resolveMaxOutputTokens(provider: ProviderConfig): number {
  const mayReason = isOpenRouterProvider(provider) || isReasoningModel(provider.model);
  return mayReason
    ? REASONING_DEFAULTS.reasoningMaxOutputTokens
    : GENERATION_LIMITS.maxOutputTokens;
}

/** Reasoning wire fields for one request, {} when none are safe to send. */
export function reasoningFields(request: ChatRequest): JsonRecord {
  const { provider, reasoning } = request;
  if (isOpenRouterProvider(provider)) {
    return { reasoning: { effort: reasoning.effort, exclude: reasoning.exclude } };
  }
  if (!isReasoningModel(provider.model)) return {};
  if (provider.protocol === PROTOCOLS.openAiChat) {
    // OpenAI chat reasoning_effort has no "none"; low is the floor.
    const effort =
      reasoning.effort === REASONING_EFFORTS.none ? REASONING_EFFORTS.low : reasoning.effort;
    return { reasoning_effort: effort };
  }
  if (provider.protocol === PROTOCOLS.openAiResponses) {
    const effort =
      reasoning.effort === REASONING_EFFORTS.none ? REASONING_EFFORTS.low : reasoning.effort;
    return { reasoning: { effort } };
  }
  return {};
}

/** True for finish reasons meaning the output cap cut the answer off. */
export function isLengthFinish(finishReason: string | null): boolean {
  return finishReason === "length" || finishReason === "max_tokens";
}

/**
 * The finish=length retry is never identical to the failed call:
 * reasoning is excluded and minimized, and the output cap grows
 * (bounded), so the retry spends its budget on the answer.
 */
export function lengthRetryRequest(request: ChatRequest): ChatRequest {
  const enlarged = Math.min(
    REASONING_DEFAULTS.lengthRetryMaxOutputTokens,
    request.maxOutputTokens * REASONING_DEFAULTS.lengthRetryTokenMultiplier,
  );
  return {
    ...request,
    maxOutputTokens: Math.max(enlarged, request.maxOutputTokens + 1),
    reasoning: { effort: REASONING_EFFORTS.none, exclude: true },
    provider: {
      ...request.provider,
      capabilities: { ...request.provider.capabilities, streaming: false },
    },
  };
}
