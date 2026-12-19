import { describe, expect, it } from "vitest";
import { AUTH_STYLES, PROTOCOLS, STRUCTURED_MODES } from "../types.js";
import { createLlmClient } from "./client.js";
import {
  jsonResponse,
  mockFetch,
  providerWith,
  requestWith,
  sseResponse,
  withMode,
} from "./test-support.js";

/** Empty-stream retry is dialect-agnostic (empty-retry.ts): thinking-only
 * Anthropic and reasoning-only Responses streams retry the same way. */

describe("empty-stream retry in other dialects", () => {
  it("anthropic thinking-only and responses reasoning-only streams retry too", async () => {
    const anthropic = mockFetch((_call, index) =>
      index === 0
        ? sseResponse([
            JSON.stringify({
              type: "content_block_delta",
              delta: { type: "thinking_delta", thinking: "hmm" },
            }),
            JSON.stringify({
              type: "message_delta",
              delta: { stop_reason: "max_tokens" },
              usage: { output_tokens: 9 },
            }),
          ])
        : jsonResponse({
            stop_reason: "end_turn",
            content: [{ type: "text", text: "{}" }],
            usage: { input_tokens: 4, output_tokens: 2 },
          }),
    );
    const anthropicBase = providerWith({
      protocol: PROTOCOLS.anthropicMessages,
      authStyle: AUTH_STYLES.xApiKey,
    });
    const anthropicProvider = withMode(anthropicBase, STRUCTURED_MODES.toolUse);
    const a = await createLlmClient().complete(
      requestWith(anthropicProvider, anthropic.fetchFn, []),
    );
    expect(a.text).toBe("{}");
    expect(a.reasoningText).toBe("hmm");
    expect(anthropic.calls).toHaveLength(2);

    const responses = mockFetch((_call, index) =>
      index === 0
        ? sseResponse([
            JSON.stringify({ type: "response.reasoning_text.delta", delta: "hmm" }),
            JSON.stringify({
              type: "response.completed",
              response: { status: "incomplete", usage: { input_tokens: 4, output_tokens: 9 } },
            }),
          ])
        : jsonResponse({
            status: "completed",
            output_text: "{}",
            usage: { input_tokens: 4, output_tokens: 2 },
          }),
    );
    const r = await createLlmClient().complete(
      requestWith(providerWith({ protocol: PROTOCOLS.openAiResponses }), responses.fetchFn, []),
    );
    expect(r.text).toBe("{}");
    expect(r.reasoningText).toBe("hmm");
    expect(responses.calls).toHaveLength(2);
  });
});
