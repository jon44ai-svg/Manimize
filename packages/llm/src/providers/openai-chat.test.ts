import { describe, expect, it } from "vitest";
import { STRUCTURED_MODES } from "../types.js";
import { createLlmClient } from "./client.js";
import {
  bodyRecord,
  jsonResponse,
  mockFetch,
  providerWith,
  requestWith,
  sseResponse,
  withMode,
} from "./test-support.js";

const client = createLlmClient();

describe("openai-chat dialect", () => {
  it("streams deltas, sends json-schema response_format, parses usage", async () => {
    const deltas: string[] = [];
    const { fetchFn, calls } = mockFetch(() =>
      sseResponse([
        JSON.stringify({ model: "m1", choices: [{ delta: { content: '{"kind":' } }] }),
        JSON.stringify({
          choices: [{ delta: { content: '"scene"}' }, finish_reason: "stop" }],
          usage: { prompt_tokens: 11, completion_tokens: 7 },
        }),
        "[DONE]",
      ]),
    );
    const result = await client.complete(requestWith(providerWith({}), fetchFn, deltas));
    expect(result.text).toBe('{"kind":"scene"}');
    expect(deltas).toEqual(['{"kind":', '"scene"}']);
    expect(result.usage).toEqual({
      inputTokens: 11,
      outputTokens: 7,
      costUsd: null,
      reasoningTokens: null,
    });
    expect(result.finishReason).toBe("stop");
    const call = calls[0];
    if (call === undefined) throw new Error("no call");
    expect(call.url).toBe("https://example.test/v1/chat/completions");
    expect(call.headers["authorization"]).toBe("Bearer sk-test-secret");
    const body = bodyRecord(call);
    expect(body["stream"]).toBe(true);
    expect(body["response_format"]).toEqual({
      type: "json_schema",
      json_schema: {
        name: "scene_envelope",
        schema: { type: "object", properties: { kind: { type: "string" } } },
        strict: true,
      },
    });
  });

  it("non-streaming tool-use returns tool arguments as text", async () => {
    const deltas: string[] = [];
    const provider = withMode(
      providerWith({
        capabilities: {
          streaming: false,
          structuredOutput: STRUCTURED_MODES.toolUse,
          modelList: true,
          usage: true,
        },
      }),
      STRUCTURED_MODES.toolUse,
    );
    const { fetchFn, calls } = mockFetch(() =>
      jsonResponse({
        model: "m2",
        choices: [
          {
            message: {
              content: null,
              tool_calls: [{ function: { arguments: '{"kind":"explain"}' } }],
            },
            finish_reason: "tool_calls",
          },
        ],
        usage: { prompt_tokens: 3, completion_tokens: 4 },
      }),
    );
    const result = await client.complete(requestWith(provider, fetchFn, deltas));
    expect(result.text).toBe('{"kind":"explain"}');
    expect(deltas).toEqual(['{"kind":"explain"}']);
    const call = calls[0];
    if (call === undefined) throw new Error("no call");
    const body = bodyRecord(call);
    expect(body["stream"]).toBe(false);
    expect(body["tool_choice"]).toEqual({
      type: "function",
      function: { name: "scene_envelope" },
    });
  });

  it("json-object and prompt-only modes shape the body", async () => {
    for (const mode of [STRUCTURED_MODES.jsonObject, STRUCTURED_MODES.promptOnly]) {
      const { fetchFn, calls } = mockFetch(() =>
        jsonResponse({ choices: [{ message: { content: "{}" } }] }),
      );
      const provider = withMode(
        providerWith({
          capabilities: {
            streaming: false,
            structuredOutput: mode,
            modelList: true,
            usage: true,
          },
        }),
        mode,
      );
      await client.complete(requestWith(provider, fetchFn, []));
      const call = calls[0];
      if (call === undefined) throw new Error("no call");
      const body = bodyRecord(call);
      if (mode === STRUCTURED_MODES.jsonObject) {
        expect(body["response_format"]).toEqual({ type: "json_object" });
      } else {
        expect(body["response_format"]).toBeUndefined();
        expect(body["tools"]).toBeUndefined();
      }
    }
  });

  it("honours a custom base URL and extra headers", async () => {
    const { fetchFn, calls } = mockFetch(() =>
      jsonResponse({ choices: [{ message: { content: "hi" } }] }),
    );
    const provider = providerWith({
      baseUrl: "http://127.0.0.1:9999/custom/",
      extraHeaders: { "x-team": "manimize" },
      capabilities: {
        streaming: false,
        structuredOutput: STRUCTURED_MODES.promptOnly,
        modelList: true,
        usage: true,
      },
    });
    await client.complete(requestWith(provider, fetchFn, []));
    const call = calls[0];
    if (call === undefined) throw new Error("no call");
    expect(call.url).toBe("http://127.0.0.1:9999/custom/chat/completions");
    expect(call.headers["x-team"]).toBe("manimize");
  });
});
