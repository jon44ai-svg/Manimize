import { describe, expect, it } from "vitest";
import { GENERATION_LIMITS, REASONING_DEFAULTS } from "../config.js";
import { PROTOCOLS, type ChatRequest, type ProviderConfig } from "../types.js";
import {
  isLengthFinish,
  lengthRetryRequest,
  reasoningFields,
  resolveMaxOutputTokens,
  resolveReasoning,
} from "./reasoning.js";
import { providerWith, requestWith } from "./test-support.js";

/** Reasoning defaults, wire fields and the finish=length retry shape. */

function requestFor(provider: ProviderConfig): ChatRequest {
  return requestWith(provider, () => Promise.reject(new Error("no fetch")), []);
}

describe("reasoning policy", () => {
  it("defaults to low effort, reasoning excluded", () => {
    expect(resolveReasoning(providerWith({}))).toEqual({ effort: "low", exclude: true });
  });

  it("OpenRouter gets reasoning {effort, exclude} and output headroom", () => {
    const provider = providerWith({
      id: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "deepseek/deepseek-v4.1-flash",
    });
    expect(reasoningFields(requestFor(provider))).toEqual({
      reasoning: { effort: "low", exclude: true },
    });
    expect(resolveMaxOutputTokens(provider)).toBe(REASONING_DEFAULTS.reasoningMaxOutputTokens);
  });

  it("reasoning models on OpenAI protocols get an effort field", () => {
    const chat = providerWith({ model: "o4-mini" });
    expect(reasoningFields(requestFor(chat))).toEqual({ reasoning_effort: "low" });
    const responses = providerWith({ model: "gpt-5", protocol: PROTOCOLS.openAiResponses });
    expect(reasoningFields(requestFor(responses))).toEqual({ reasoning: { effort: "low" } });
    expect(resolveMaxOutputTokens(chat)).toBe(REASONING_DEFAULTS.reasoningMaxOutputTokens);
  });

  it("unknown endpoints/models get no reasoning field (no 400 risk)", () => {
    const provider = providerWith({ model: "some-local-model" });
    expect(reasoningFields(requestFor(provider))).toEqual({});
    expect(resolveMaxOutputTokens(provider)).toBe(GENERATION_LIMITS.maxOutputTokens);
    const anthropic = providerWith({
      model: "claude-sonnet-4-5",
      protocol: PROTOCOLS.anthropicMessages,
    });
    expect(reasoningFields(requestFor(anthropic))).toEqual({});
  });

  it("length retry: bigger cap, reasoning none+excluded, non-streaming", () => {
    const provider = providerWith({
      id: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "meta/muse",
    });
    const retry = lengthRetryRequest(requestFor(provider));
    expect(retry.maxOutputTokens).toBeGreaterThan(512);
    expect(retry.maxOutputTokens).toBeLessThanOrEqual(
      REASONING_DEFAULTS.lengthRetryMaxOutputTokens,
    );
    expect(retry.reasoning).toEqual({ effort: "none", exclude: true });
    expect(retry.provider.capabilities.streaming).toBe(false);
    expect(reasoningFields(retry)).toEqual({ reasoning: { effort: "none", exclude: true } });
  });

  it("isLengthFinish covers length and max_tokens only", () => {
    expect(isLengthFinish("length")).toBe(true);
    expect(isLengthFinish("max_tokens")).toBe(true);
    expect(isLengthFinish("stop")).toBe(false);
    expect(isLengthFinish(null)).toBe(false);
  });
});
