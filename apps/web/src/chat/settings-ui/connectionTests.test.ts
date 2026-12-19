import { describe, expect, it } from "vitest";
import type { DecisionProviderConfig, FetchFn, ProviderConfig } from "@manimize/llm";
import { testChatConnection, testDecisionConnection } from "./connectionTests";

const CHAT_PROVIDER: ProviderConfig = {
  id: "openrouter",
  name: "OpenRouter",
  protocol: "openai-chat",
  baseUrl: "https://openrouter.ai/api/v1",
  authStyle: "bearer",
  requiresKey: true,
  model: "some/model",
  capabilities: { streaming: true, structuredOutput: "json-schema", modelList: true, usage: true },
  extraHeaders: {},
};

const DECISION_PROVIDER: DecisionProviderConfig = {
  id: "openrouter-systemone",
  name: "OpenRouter System One (Jev)",
  baseUrl: "https://openrouter.ai/api",
  path: "/v1/systemone",
  model: "jev-latest",
  requiresKey: true,
};

function jsonFetch(status: number, body: unknown): FetchFn {
  return () =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
}

const signal = () => AbortSignal.timeout(5_000);

describe("testChatConnection", () => {
  it("reports connected with the model count and chosen-model presence", async () => {
    const result = await testChatConnection({
      provider: CHAT_PROVIDER,
      apiKey: "sk-test",
      fetchFn: jsonFetch(200, { data: [{ id: "some/model" }, { id: "other/model" }] }),
      signal: signal(),
    });
    expect(result.ok).toBe(true);
    expect(result.headline).toContain("Connected to OpenRouter — 2 models");
    expect(result.detail).toContain("available");
  });

  it("maps HTTP failures with status and never echoes the key", async () => {
    const result = await testChatConnection({
      provider: CHAT_PROVIDER,
      apiKey: "sk-secret-value",
      fetchFn: jsonFetch(401, { error: { message: "bad key sk-secret-value" } }),
      signal: signal(),
    });
    expect(result.ok).toBe(false);
    expect(result.headline).toContain("HTTP 401");
    expect(`${result.headline} ${result.detail ?? ""}`).not.toContain("sk-secret-value");
  });

  it("fails fast with an honest message when the key is missing", async () => {
    let called = false;
    const result = await testChatConnection({
      provider: CHAT_PROVIDER,
      apiKey: null,
      fetchFn: () => {
        called = true;
        return Promise.reject(new Error("should not be called"));
      },
      signal: signal(),
    });
    expect(called).toBe(false);
    expect(result).toMatchObject({ ok: false, headline: "No API key yet" });
  });
});

describe("testDecisionConnection", () => {
  it("sends one sample choice question and shows top choice + distribution", async () => {
    let requestedUrl = "";
    const fetchFn: FetchFn = (input) => {
      requestedUrl = input;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            model: "jev-1.14.0",
            answers: {
              topic: {
                type: "choice",
                choice: "physics",
                probabilities: { physics: 0.9, algebra: 0.07, geometry: 0.03 },
                confidence: 0.9,
              },
            },
            usage: { input_tokens: 10, output_tokens: 2 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    };
    const result = await testDecisionConnection({
      provider: DECISION_PROVIDER,
      apiKey: "sk-test",
      fetchFn,
      signal: signal(),
    });
    expect(requestedUrl).toBe("https://openrouter.ai/api/v1/systemone");
    expect(result.ok).toBe(true);
    expect(result.headline).toBe("Decision model answered: physics (90%)");
    expect(result.detail).toContain("algebra 7%");
    expect(result.detail).toContain("jev-1.14.0");
  });

  it("maps decision HTTP failures with status, key scrubbed", async () => {
    const result = await testDecisionConnection({
      provider: DECISION_PROVIDER,
      apiKey: "sk-secret-value",
      fetchFn: jsonFetch(403, { error: { message: "forbidden" } }),
      signal: signal(),
    });
    expect(result.ok).toBe(false);
    expect(result.headline).toContain("HTTP 403");
    expect(`${result.headline} ${result.detail ?? ""}`).not.toContain("sk-secret-value");
  });
});
