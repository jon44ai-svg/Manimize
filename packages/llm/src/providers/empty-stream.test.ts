import { describe, expect, it } from "vitest";
import { STRUCTURED_MODES } from "../types.js";
import { createLlmClient } from "./client.js";
import {
  bodyAt,
  genericProvider400,
  jsonResponse,
  mockFetch,
  providerWith,
  requestWith,
  responseFormatTypes,
  sseResponse,
  withMode,
  withStreaming,
} from "./test-support.js";
import { tokenUsage } from "./usage.js";

/** Empty-stream resilience: reasoning-only streams retry once
 * non-streaming in the same mode; failures explain themselves. */

function reasoningOnlyStream(): Response {
  return sseResponse([
    JSON.stringify({ choices: [{ delta: { reasoning: "thinking..." } }] }),
    JSON.stringify({ choices: [{ delta: {}, finish_reason: "length" }] }),
    JSON.stringify({
      choices: [],
      usage: { prompt_tokens: 10, completion_tokens: 8, cost: 0.001 },
    }),
    "[DONE]",
  ]);
}

describe("empty-stream retry", () => {
  it("reasoning-only stream retries non-streaming, usage + reasoning accumulate", async () => {
    const deltas: string[] = [];
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index === 0
        ? reasoningOnlyStream()
        : jsonResponse({
            choices: [{ message: { content: "{}", reasoning: "done" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.002 },
          }),
    );
    const provider = providerWith({ id: "openrouter", name: "OpenRouter" });
    const result = await createLlmClient().complete(requestWith(provider, fetchFn, deltas));
    expect(result.text).toBe("{}");
    expect(deltas).toEqual(["{}"]);
    expect(calls).toHaveLength(2);
    expect(bodyAt(calls, 0)["stream"]).toBe(true);
    expect(bodyAt(calls, 1)["stream"]).toBe(false);
    expect(responseFormatTypes(calls)).toEqual(["json_schema", "json_schema"]);
    expect(result.usage).toEqual(tokenUsage(20, 13, 0.003, null));
    expect(result.reasoningText).toBe("thinking...\ndone");
    expect(result.finishReason).toBe("stop");
  });

  it("empty + empty fails with finish reason and reasoning volume", async () => {
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index === 0
        ? reasoningOnlyStream()
        : jsonResponse({
            choices: [
              { message: { content: "", reasoning: "still thinking" }, finish_reason: "length" },
            ],
          }),
    );
    const attempt = createLlmClient().complete(requestWith(providerWith({}), fetchFn, []));
    await expect(attempt).rejects.toMatchObject({ code: "bad_response" });
    await expect(attempt).rejects.toThrow(/finish reason: length/);
    await expect(attempt).rejects.toThrow(/reasoning-only output \(11 chars/);
    await expect(attempt).rejects.toThrow(
      /automatic retry \(reasoning excluded, larger output budget\) also returned no completion/,
    );
    expect(calls).toHaveLength(2);
  });

  it("retry provider failure keeps status and explains the retry", async () => {
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index === 0
        ? reasoningOnlyStream()
        : jsonResponse({ error: { message: "upstream exploded" } }, 500),
    );
    const attempt = createLlmClient().complete(requestWith(providerWith({}), fetchFn, []));
    await expect(attempt).rejects.toMatchObject({ code: "http", status: 500 });
    await expect(attempt).rejects.toThrow(/automatic retry failed: .*HTTP 500/);
    expect(calls).toHaveLength(2);
  });

  it("a 400 on the retry still walks the degradation ladder", async () => {
    const { fetchFn, calls } = mockFetch((_call, index) => {
      if (index === 0) return reasoningOnlyStream();
      if (index === 1) return genericProvider400();
      return sseResponse([JSON.stringify({ choices: [{ delta: { content: "{}" } }] }), "[DONE]"]);
    });
    const result = await createLlmClient().complete(requestWith(providerWith({}), fetchFn, []));
    expect(result.text).toBe("{}");
    expect(responseFormatTypes(calls)).toEqual(["json_schema", "json_schema", "json_object"]);
    expect(calls.map((call) => bodyAt([call], 0)["stream"])).toEqual([true, false, true]);
  });

  it("never retries after abort; non-streaming finish=length retries bigger", async () => {
    const controller = new AbortController();
    const aborted = mockFetch(() => {
      controller.abort();
      return reasoningOnlyStream();
    });
    const request = {
      ...requestWith(providerWith({}), aborted.fetchFn, []),
      signal: controller.signal,
    };
    await expect(createLlmClient().complete(request)).rejects.toThrow(/no completion text/);
    expect(aborted.calls).toHaveLength(1);

    const plain = mockFetch(() =>
      jsonResponse({
        choices: [{ message: { content: null, reasoning: "hmm" }, finish_reason: "length" }],
        usage: { prompt_tokens: 10, completion_tokens: 512, cost: 0.004 },
      }),
    );
    const provider = withStreaming(withMode(providerWith({}), STRUCTURED_MODES.promptOnly), false);
    const attempt = createLlmClient().complete(requestWith(provider, plain.fetchFn, []));
    await expect(attempt).rejects.toThrow(/finish reason: length/);
    // One retry with a larger output budget, never an identical call.
    expect(plain.calls).toHaveLength(2);
    expect(bodyAt(plain.calls, 1)["max_tokens"]).toBeGreaterThan(
      Number(bodyAt(plain.calls, 0)["max_tokens"]),
    );
    // Usage from both empty calls is counted on the final error.
    await expect(attempt).rejects.toMatchObject({
      usage: { inputTokens: 20, outputTokens: 1024, costUsd: 0.008 },
    });
  });
});
