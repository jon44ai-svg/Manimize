import { describe, expect, it } from "vitest";
import { LlmError, type DecisionProviderConfig, type FetchFn } from "../types.js";
import { createDecisionClient } from "./client.js";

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

describe("createDecisionClient errors", () => {
  it("rejects malformed answers as bad_response", async () => {
    const capture: { url: string; init: RequestInit | null } = { url: "", init: null };
    const attempt = decide(
      jsonFetch(
        { model: "jev-latest", answers: { unsafe: { type: "noul", noul: 2 } } },
        200,
        capture,
      ),
    );
    await expect(attempt).rejects.toMatchObject({ code: "bad_response" });
  });

  it("maps HTTP errors without leaking the key", async () => {
    const capture: { url: string; init: RequestInit | null } = { url: "", init: null };
    const attempt = decide(jsonFetch({ error: SECRET }, 401, capture));
    const error: unknown = await attempt.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LlmError);
    expect(error instanceof LlmError ? error.code : "").toBe("http");
    expect(error instanceof LlmError ? error.status : null).toBe(401);
    expect(error instanceof Error ? error.message : "").not.toContain(SECRET);
  });

  it("requires a key only when the provider does", async () => {
    const capture: { url: string; init: RequestInit | null } = { url: "", init: null };
    await expect(decide(jsonFetch({}, 200, capture), null)).rejects.toMatchObject({
      code: "missing_key",
    });
    expect(capture.url).toBe("");
  });
});
