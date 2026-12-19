import { describe, expect, it } from "vitest";
import { tokenUsage } from "../providers/usage.js";
import type { DecisionProviderConfig, FetchFn } from "../types.js";
import { createDecisionClient } from "./client.js";
import { DECISION_PRESETS, decisionPresetById } from "./presets.js";

const provider: DecisionProviderConfig = {
  id: "typesafe-jev",
  name: "TypeSafe Jev (direct)",
  baseUrl: "https://api.typesafe.ai/",
  path: "/v1/systemone",
  model: "jev-latest",
  requiresKey: true,
};
const SECRET = "sk-test-secret-value";

function jsonFetch(
  payload: unknown,
  status: number,
  capture: { url: string; init: RequestInit | null },
): FetchFn {
  return (url, init) => {
    capture.url = url;
    capture.init = init;
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
}

function decide(fetchFn: FetchFn, apiKey: string | null = SECRET) {
  return createDecisionClient().decide({
    provider,
    apiKey,
    state: { prompt: "a pendulum" },
    questions: {
      unsafe: { type: "noul", instructions: "Is it unsafe?", criteria: "It is unsafe" },
      intent: {
        type: "choice",
        instructions: "What next?",
        criteria: { "new-scene": "Create", clarify: null },
      },
      quality: {
        type: "score",
        instructions: "How good?",
        criteria: ["bad", "ok", "great"],
      },
    },
    signal: new AbortController().signal,
    fetchFn,
  });
}

describe("decision presets", () => {
  it("ships verified TypeSafe and OpenRouter presets plus custom", () => {
    expect(DECISION_PRESETS.map((preset) => preset.id)).toEqual([
      "typesafe-jev",
      "openrouter-systemone",
      "custom-systemone",
    ]);
    expect(decisionPresetById("openrouter-systemone")).toEqual(
      expect.objectContaining({ baseUrl: "https://openrouter.ai/api", path: "/v1/systemone" }),
    );
    expect(decisionPresetById("nope")).toBeNull();
  });
});

describe("createDecisionClient", () => {
  it("parses noul/choice/score wire answers and maps noul criteria", async () => {
    const capture: { url: string; init: RequestInit | null } = { url: "", init: null };
    const result = await decide(
      jsonFetch(
        {
          id: "gen-1",
          provider: "TypeSafe",
          model: "jev-1.14.0",
          answers: {
            unsafe: { type: "noul", noul: 0.04 },
            intent: {
              type: "choice",
              choice: "new-scene",
              probabilities: { "new-scene": 0.9, clarify: 0.1 },
              confidence: 0.8,
            },
            quality: {
              type: "score",
              score: 1.6,
              legend: { "0": "bad", "1": "ok", "2": "great" },
              probabilities: { "0": 0.05, "1": 0.3, "2": 0.65 },
              confidence: 0.5,
            },
          },
          usage: { input_tokens: 120, output_tokens: 12, cost: 0.001 },
        },
        200,
        capture,
      ),
    );
    expect(capture.url).toBe("https://api.typesafe.ai/v1/systemone");
    expect(
      new Headers(capture.init === null ? undefined : capture.init.headers).get("authorization"),
    ).toBe(`Bearer ${SECRET}`);
    expect(String(capture.init === null ? "" : capture.init.body)).toContain(
      '"criteria":{"true":"It is unsafe"}',
    );
    expect(result.model).toBe("jev-1.14.0");
    expect(result.usage).toEqual(tokenUsage(120, 12, 0.001, null));
    expect(result.answers["unsafe"]).toEqual({ type: "noul", noul: 0.04 });
    expect(result.answers["quality"]).toEqual({
      type: "score",
      score: 1.6,
      probabilities: [0.05, 0.3, 0.65],
      confidence: 0.5,
    });
  });

  it("accepts array score probabilities and missing usage from custom servers", async () => {
    const capture: { url: string; init: RequestInit | null } = { url: "", init: null };
    const result = await decide(
      jsonFetch(
        {
          answers: {
            unsafe: { type: "noul", noul: 0.5 },
            intent: {
              type: "choice",
              choice: "clarify",
              probabilities: { "new-scene": 0.25, clarify: 0.75 },
              confidence: 0.5,
            },
            quality: {
              type: "score",
              score: 1,
              probabilities: [0.2, 0.6, 0.2],
              confidence: 0.4,
            },
          },
        },
        200,
        capture,
      ),
    );
    expect(result.model).toBe("jev-latest");
    expect(result.usage).toEqual(tokenUsage(null, null, null, null));
  });
});
