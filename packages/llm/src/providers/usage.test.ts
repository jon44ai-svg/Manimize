import { describe, expect, it } from "vitest";
import { AUTH_STYLES, PROTOCOLS, STRUCTURED_MODES } from "../types.js";
import { createLlmClient } from "./client.js";
import {
  bodyAt,
  jsonResponse,
  mockFetch,
  providerWith,
  requestWith,
  sseResponse,
  withMode,
  withStreaming,
} from "./test-support.js";
import { tokenUsage } from "./usage.js";

/** Usage accounting (docs/PROVIDERS.md): OpenRouter opt-in, provider-
 * reported cost, reasoning tokens, nulls instead of invented zeros. */

const openRouter = providerWith({
  id: "openrouter",
  name: "OpenRouter",
  baseUrl: "https://openrouter.ai/api/v1",
});

describe("openai-chat usage", () => {
  it("openrouter streaming opts into usage and parses cost + reasoning", async () => {
    const deltas: string[] = [];
    const { fetchFn, calls } = mockFetch(() =>
      sseResponse([
        JSON.stringify({ choices: [{ delta: { reasoning: "thinking " } }] }),
        JSON.stringify({ choices: [{ delta: { reasoning_content: "hard" } }] }),
        JSON.stringify({ choices: [{ delta: { content: "{}" }, finish_reason: "stop" }] }),
        JSON.stringify({
          choices: [],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 40,
            completion_tokens_details: { reasoning_tokens: 25 },
            cost: 0.00123,
          },
        }),
        "[DONE]",
      ]),
    );
    const result = await createLlmClient().complete(requestWith(openRouter, fetchFn, deltas));
    expect(bodyAt(calls, 0)["usage"]).toEqual({ include: true });
    expect(bodyAt(calls, 0)["stream_options"]).toEqual({ include_usage: true });
    expect(result.usage).toEqual(tokenUsage(100, 40, 0.00123, 25));
    expect(result.reasoningText).toBe("thinking hard");
    expect(deltas).toEqual(["{}"]);
  });

  it("openrouter non-streaming opts in too; host match works for custom ids", async () => {
    const { fetchFn, calls } = mockFetch(() =>
      jsonResponse({
        choices: [{ message: { content: "{}", reasoning: "because" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 3, completion_tokens: 4, cost: 0.0001, reasoning_tokens: 1 },
      }),
    );
    const custom = providerWith({ id: "custom", baseUrl: "https://openrouter.ai/api/v1" });
    const provider = withStreaming(withMode(custom, STRUCTURED_MODES.promptOnly), false);
    const result = await createLlmClient().complete(requestWith(provider, fetchFn, []));
    expect(bodyAt(calls, 0)["usage"]).toEqual({ include: true });
    expect(result.usage.costUsd).toBe(0.0001);
    expect(result.usage.reasoningTokens).toBe(1);
    expect(result.reasoningText).toBe("because");
  });

  it("other endpoints get no usage field; missing usage is nulls, not zeros", async () => {
    const { fetchFn, calls } = mockFetch(() =>
      sseResponse([JSON.stringify({ choices: [{ delta: { content: "{}" } }] }), "[DONE]"]),
    );
    const result = await createLlmClient().complete(requestWith(providerWith({}), fetchFn, []));
    expect(bodyAt(calls, 0)["usage"]).toBeUndefined();
    expect(result.usage).toEqual(tokenUsage(null, null, null, null));
    expect(result.reasoningText).toBe("");
  });
});

describe("responses + anthropic usage", () => {
  it("responses parses output_tokens_details reasoning and summary deltas", async () => {
    const { fetchFn } = mockFetch(() =>
      sseResponse([
        JSON.stringify({ type: "response.reasoning_summary_text.delta", delta: "plan " }),
        JSON.stringify({ type: "response.output_text.delta", delta: "{}" }),
        JSON.stringify({
          type: "response.completed",
          response: {
            model: "r1",
            status: "completed",
            usage: {
              input_tokens: 20,
              output_tokens: 30,
              output_tokens_details: { reasoning_tokens: 12 },
            },
          },
        }),
      ]),
    );
    const provider = providerWith({ protocol: PROTOCOLS.openAiResponses });
    const result = await createLlmClient().complete(requestWith(provider, fetchFn, []));
    expect(result.usage).toEqual(tokenUsage(20, 30, null, 12));
    expect(result.reasoningText).toBe("plan ");
  });

  it("anthropic merges message_start/delta, adds cache tokens, captures thinking", async () => {
    const { fetchFn } = mockFetch(() =>
      sseResponse([
        JSON.stringify({
          type: "message_start",
          message: {
            model: "claude-test",
            usage: {
              input_tokens: 30,
              cache_creation_input_tokens: 10,
              cache_read_input_tokens: 5,
              output_tokens: 1,
            },
          },
        }),
        JSON.stringify({
          type: "content_block_delta",
          delta: { type: "thinking_delta", thinking: "hmm " },
        }),
        JSON.stringify({
          type: "content_block_delta",
          delta: { type: "text_delta", text: "{}" },
        }),
        JSON.stringify({
          type: "message_delta",
          delta: { stop_reason: "end_turn" },
          usage: { output_tokens: 12 },
        }),
      ]),
    );
    const anthropic = providerWith({
      protocol: PROTOCOLS.anthropicMessages,
      authStyle: AUTH_STYLES.xApiKey,
      baseUrl: "https://api.anthropic.com/v1",
    });
    const provider = withMode(anthropic, STRUCTURED_MODES.toolUse);
    const result = await createLlmClient().complete(requestWith(provider, fetchFn, []));
    expect(result.usage.inputTokens).toBe(45);
    expect(result.usage.outputTokens).toBe(12);
    expect(result.usage.costUsd).toBeNull();
    expect(result.reasoningText).toBe("hmm ");
  });
});
