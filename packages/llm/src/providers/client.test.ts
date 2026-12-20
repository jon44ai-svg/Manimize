import { describe, expect, it } from "vitest";
import { AUTH_STYLES, LlmError, STRUCTURED_MODES, type FetchFn } from "../types.js";
import { createLlmClient } from "./client.js";
import { presetById, PROVIDER_PRESETS } from "./presets.js";
import { jsonResponse, mockFetch, providerWith, requestWith, withMode } from "./test-support.js";
const client = createLlmClient();
const signal = new AbortController().signal;

describe("presets", () => {
  it("keeps the verified registry with local no-key presets", () => {
    const ids = PROVIDER_PRESETS.map((preset) => preset.id);
    expect(ids).toEqual([
      "openai",
      "openai-responses",
      "anthropic",
      "openrouter",
      "google-gemini",
      "deepseek",
      "groq",
      "fireworks",
      "together",
      "xai",
      "mistral",
      "ollama",
      "lm-studio",
    ]);
    for (const id of ["ollama", "lm-studio"]) {
      const local = presetById(id);
      expect(local?.requiresKey).toBe(false);
      expect(local?.authStyle).toBe(AUTH_STYLES.none);
    }
    expect(presetById("deepseek")?.capabilities.structuredOutput).toBe(STRUCTURED_MODES.jsonObject);
    expect(presetById("nope")).toBeNull();
  });
});
describe("client behaviour", () => {
  it("sends no auth header for a no-key local provider", async () => {
    const { fetchFn, calls } = mockFetch(() =>
      jsonResponse({ choices: [{ message: { content: "{}" } }] }),
    );
    const local = presetById("ollama");
    if (local === null) throw new Error("missing preset");
    const provider = {
      ...local,
      model: "llama-test",
      capabilities: { ...local.capabilities, streaming: false },
    };
    const request = { ...requestWith(provider, fetchFn, []), apiKey: null };
    await client.complete(request);
    const call = calls[0];
    if (call === undefined) throw new Error("no call");
    expect(call.url).toBe("http://localhost:11434/v1/chat/completions");
    expect(call.headers["authorization"]).toBeUndefined();
    expect(call.headers["x-api-key"]).toBeUndefined();
  });
  it("rejects a missing key before any fetch", async () => {
    const { fetchFn, calls } = mockFetch(() => jsonResponse({}));
    const request = { ...requestWith(providerWith({}), fetchFn, []), apiKey: null };
    await expect(client.complete(request)).rejects.toMatchObject({ code: "missing_key" });
    expect(calls).toHaveLength(0);
  });
  it("maps HTTP errors to LlmError without leaking the key", async () => {
    const { fetchFn } = mockFetch(() =>
      jsonResponse({ error: { message: "bad key sk-test-secret Bearer sk-test-secret" } }, 401),
    );
    const failure = await client
      .complete(requestWith(providerWith({}), fetchFn, []))
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(LlmError);
    if (failure instanceof LlmError) {
      expect(failure.code).toBe("http");
      expect(failure.status).toBe(401);
      expect(failure.message).not.toContain("sk-test-secret");
      expect(failure.message).toContain("[redacted]");
    }
  });
  it("degrades json-schema to json-object on structured rejection", async () => {
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index === 0
        ? jsonResponse({ error: { message: "response_format json_schema unsupported" } }, 400)
        : jsonResponse({ choices: [{ message: { content: '{"kind":"scene"}' } }] }),
    );
    const provider = providerWith({
      capabilities: {
        streaming: false,
        structuredOutput: STRUCTURED_MODES.jsonSchema,
        modelList: true,
        usage: true,
      },
    });
    const result = await createLlmClient().complete(requestWith(provider, fetchFn, []));
    expect(result.text).toBe('{"kind":"scene"}');
    expect(calls).toHaveLength(2);
  });
  // Contract change 2026-12-19: any 400/422 with a structured field sent
  // walks the bounded ladder (aggregators report rejections generically).
  it("walks the bounded ladder even on an unrelated 400, then surfaces it", async () => {
    const { fetchFn, calls } = mockFetch(() =>
      jsonResponse({ error: { message: "model not found" } }, 400),
    );
    const attempt = createLlmClient().complete(requestWith(providerWith({}), fetchFn, []));
    await expect(attempt).rejects.toThrow("model not found");
    expect(calls).toHaveLength(3);
  });
  it("maps abort and network failures", async () => {
    const aborting: FetchFn = () => Promise.reject(new DOMException("aborted", "AbortError"));
    await expect(
      client.complete(requestWith(providerWith({}), aborting, [])),
    ).rejects.toMatchObject({ code: "aborted" });
    const offline: FetchFn = () => Promise.reject(new Error("socket hangup"));
    await expect(client.complete(requestWith(providerWith({}), offline, []))).rejects.toMatchObject(
      { code: "network" },
    );
  });
  it("lists models from data/models/bare-array shapes", async () => {
    const shapes: unknown[] = [
      { data: [{ id: "a" }, { id: "b" }] },
      { models: [{ name: "c" }] },
      [{ id: "d" }],
    ];
    for (const shape of shapes) {
      const { fetchFn, calls } = mockFetch(() => jsonResponse(shape));
      const ids = await client.listModels({
        provider: providerWith({}),
        apiKey: "sk-test-secret",
        signal,
        fetchFn,
      });
      expect(ids.length).toBeGreaterThan(0);
      expect(calls[0]?.url).toBe("https://example.test/v1/models");
      expect(calls[0]?.method).toBe("GET");
    }
  });

  it("listModels failure throws LlmError for manual-id fallback", async () => {
    const { fetchFn } = mockFetch(() => jsonResponse({ error: { message: "nope" } }, 404));
    await expect(
      client.listModels({ provider: providerWith({}), apiKey: "k", signal, fetchFn }),
    ).rejects.toBeInstanceOf(LlmError);
    const empty = mockFetch(() => jsonResponse({ data: [] }));
    await expect(
      client.listModels({
        provider: withMode(providerWith({}), STRUCTURED_MODES.promptOnly),
        apiKey: "k",
        signal,
        fetchFn: empty.fetchFn,
      }),
    ).rejects.toMatchObject({ code: "bad_response" });
  });
});
