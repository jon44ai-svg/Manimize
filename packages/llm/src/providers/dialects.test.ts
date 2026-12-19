import { describe, expect, it } from "vitest";
import { AUTH_STYLES, PROTOCOLS, STRUCTURED_MODES } from "../types.js";
import { tokenUsage } from "./usage.js";
import { createLlmClient } from "./client.js";
import {
  bodyRecord,
  jsonResponse,
  mockFetch,
  providerWith,
  requestWith,
  sseResponse,
} from "./test-support.js";

const client = createLlmClient();

describe("openai-responses dialect", () => {
  it("streams output_text deltas and reads completed usage", async () => {
    const deltas: string[] = [];
    const { fetchFn, calls } = mockFetch(() =>
      sseResponse([
        JSON.stringify({ type: "response.output_text.delta", delta: '{"kind":' }),
        JSON.stringify({ type: "response.output_text.delta", delta: '"patch"}' }),
        JSON.stringify({
          type: "response.completed",
          response: {
            model: "r1",
            status: "completed",
            usage: { input_tokens: 20, output_tokens: 9 },
          },
        }),
      ]),
    );
    const provider = providerWith({ protocol: PROTOCOLS.openAiResponses });
    const result = await client.complete(requestWith(provider, fetchFn, deltas));
    expect(result.text).toBe('{"kind":"patch"}');
    expect(result.usage).toEqual(tokenUsage(20, 9, null, null));
    expect(result.finishReason).toBe("completed");
    const call = calls[0];
    if (call === undefined) throw new Error("no call");
    expect(call.url).toBe("https://example.test/v1/responses");
    const body = bodyRecord(call);
    expect(body["max_output_tokens"]).toBe(512);
    expect(body["text"]).toEqual({
      format: {
        type: "json_schema",
        name: "scene_envelope",
        schema: { type: "object", properties: { kind: { type: "string" } } },
        strict: true,
      },
    });
  });

  it("non-streaming reads output items", async () => {
    const { fetchFn } = mockFetch(() =>
      jsonResponse({
        model: "r2",
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text: '{"kind":"scene"}' }] }],
        usage: { input_tokens: 1, output_tokens: 2 },
      }),
    );
    const provider = providerWith({
      protocol: PROTOCOLS.openAiResponses,
      capabilities: {
        streaming: false,
        structuredOutput: STRUCTURED_MODES.jsonSchema,
        modelList: true,
        usage: true,
      },
    });
    const result = await client.complete(requestWith(provider, fetchFn, []));
    expect(result.text).toBe('{"kind":"scene"}');
    expect(result.model).toBe("r2");
  });
});

describe("anthropic dialect", () => {
  const anthropic = providerWith({
    protocol: PROTOCOLS.anthropicMessages,
    authStyle: AUTH_STYLES.xApiKey,
    baseUrl: "https://api.anthropic.com/v1",
    capabilities: {
      streaming: true,
      structuredOutput: STRUCTURED_MODES.toolUse,
      modelList: true,
      usage: true,
    },
  });

  it("streams tool input_json deltas with x-api-key and version headers", async () => {
    const deltas: string[] = [];
    const { fetchFn, calls } = mockFetch(() =>
      sseResponse([
        JSON.stringify({
          type: "message_start",
          message: { model: "claude-test", usage: { input_tokens: 30, output_tokens: 1 } },
        }),
        JSON.stringify({
          type: "content_block_delta",
          delta: { type: "input_json_delta", partial_json: '{"kind":' },
        }),
        JSON.stringify({
          type: "content_block_delta",
          delta: { type: "input_json_delta", partial_json: '"scene"}' },
        }),
        JSON.stringify({
          type: "message_delta",
          delta: { stop_reason: "tool_use" },
          usage: { output_tokens: 12 },
        }),
        JSON.stringify({ type: "message_stop" }),
      ]),
    );
    const result = await client.complete(requestWith(anthropic, fetchFn, deltas));
    expect(result.text).toBe('{"kind":"scene"}');
    expect(result.usage).toEqual(tokenUsage(30, 12, null, null));
    expect(result.finishReason).toBe("tool_use");
    const call = calls[0];
    if (call === undefined) throw new Error("no call");
    expect(call.url).toBe("https://api.anthropic.com/v1/messages");
    expect(call.headers["x-api-key"]).toBe("sk-test-secret");
    expect(call.headers["authorization"]).toBeUndefined();
    expect(call.headers["anthropic-version"]).toBe("2023-06-01");
    expect(call.headers["anthropic-dangerous-direct-browser-access"]).toBe("true");
    const body = bodyRecord(call);
    expect(body["system"]).toBe("Be terse.");
    expect(body["tool_choice"]).toEqual({ type: "tool", name: "scene_envelope" });
  });

  it("non-streaming serializes tool_use input", async () => {
    const { fetchFn } = mockFetch(() =>
      jsonResponse({
        model: "claude-test",
        stop_reason: "tool_use",
        content: [{ type: "tool_use", name: "scene_envelope", input: { kind: "clarify" } }],
        usage: { input_tokens: 5, output_tokens: 6 },
      }),
    );
    const provider = {
      ...anthropic,
      capabilities: { ...anthropic.capabilities, streaming: false },
    };
    const result = await client.complete(requestWith(provider, fetchFn, []));
    expect(result.text).toBe('{"kind":"clarify"}');
    expect(result.usage).toEqual(tokenUsage(5, 6, null, null));
  });
});
