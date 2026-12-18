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
  sceneOkResponse,
  sseResponse,
  withMode,
} from "./test-support.js";

/** Degradation ladder (docs/PROVIDERS.md). Regression fixture: OpenRouter's
 * generic 400 for a model without json-schema support (Jo, 2026-12-19)
 * must self-heal, not dead-end the turn. */

describe("degradation ladder", () => {
  it("generic 400 on json-schema retries as json-object and succeeds", async () => {
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index === 0 ? genericProvider400() : sceneOkResponse(),
    );
    const provider = providerWith({ id: "openrouter", name: "OpenRouter" });
    const result = await createLlmClient().complete(requestWith(provider, fetchFn, []));
    expect(result.text).toBe('{"kind":"scene"}');
    expect(responseFormatTypes(calls)).toEqual(["json_schema", "json_object"]);
  });

  it("two generic 400s step down to prompt-only", async () => {
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index < 2 ? genericProvider400() : sceneOkResponse(),
    );
    await createLlmClient().complete(requestWith(providerWith({}), fetchFn, []));
    expect(responseFormatTypes(calls)).toEqual(["json_schema", "json_object", null]);
    expect(bodyAt(calls, 2)["tools"]).toBeUndefined();
  });

  it("422 degrades too, and tool-use steps straight to prompt-only", async () => {
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index === 0 ? jsonResponse({ error: { message: "unprocessable" } }, 422) : sceneOkResponse(),
    );
    const provider = withMode(providerWith({}), STRUCTURED_MODES.toolUse);
    await createLlmClient().complete(requestWith(provider, fetchFn, []));
    expect(calls).toHaveLength(2);
    expect(bodyAt(calls, 0)["tool_choice"]).toBeDefined();
    expect(bodyAt(calls, 1)["tools"]).toBeUndefined();
  });

  it("never retries auth, rate-limit or server errors", async () => {
    for (const status of [401, 403, 404, 429, 500]) {
      const { fetchFn, calls } = mockFetch(() =>
        jsonResponse({ error: { message: "no" } }, status),
      );
      const attempt = createLlmClient().complete(requestWith(providerWith({}), fetchFn, []));
      await expect(attempt).rejects.toMatchObject({ code: "http", status });
      expect(calls).toHaveLength(1);
    }
  });

  it("does not retry a plain-text turn or a prompt-only provider", async () => {
    const plain = mockFetch(() => genericProvider400());
    const plainRequest = { ...requestWith(providerWith({}), plain.fetchFn, []), jsonSchema: null };
    await expect(createLlmClient().complete(plainRequest)).rejects.toMatchObject({ status: 400 });
    expect(plain.calls).toHaveLength(1);
    const promptOnly = mockFetch(() => genericProvider400());
    const provider = withMode(providerWith({}), STRUCTURED_MODES.promptOnly);
    const attempt = createLlmClient().complete(requestWith(provider, promptOnly.fetchFn, []));
    await expect(attempt).rejects.toMatchObject({ status: 400 });
    expect(promptOnly.calls).toHaveLength(1);
  });

  it("streaming 400 before any delta degrades without duplicating text", async () => {
    const deltas: string[] = [];
    const chunk = (content: string) => JSON.stringify({ choices: [{ delta: { content } }] });
    const { fetchFn, calls } = mockFetch((_call, index) =>
      index === 0
        ? genericProvider400()
        : sseResponse([chunk('{"kind":'), chunk('"scene"}'), "[DONE]"]),
    );
    const result = await createLlmClient().complete(requestWith(providerWith({}), fetchFn, deltas));
    expect(result.text).toBe('{"kind":"scene"}');
    expect(deltas).toEqual(['{"kind":', '"scene"}']);
    expect(bodyAt(calls, 0)["stream"]).toBe(true);
  });
});
