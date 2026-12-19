import { describe, expect, it } from "vitest";
import { LlmError, type ChatRequest, type LlmPort, type ProviderConfig } from "../types.js";
import { generateScene } from "./generate.js";
import {
  NO_DECISION_HOOKS,
  type GenerationEvent,
  type GenerationInput,
} from "./generation-types.js";
import { EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";

type Step = { readonly text: string } | { readonly hang: true } | { readonly error: Error };

function fakeLlm(steps: readonly Step[]): { llm: LlmPort; requests: ChatRequest[] } {
  const queue = [...steps];
  const requests: ChatRequest[] = [];
  return {
    requests,
    llm: {
      complete: (request) => {
        requests.push(request);
        const step = queue.shift();
        if (step === undefined) return Promise.reject(new Error("fake llm exhausted"));
        if ("error" in step) return Promise.reject(step.error);
        if ("hang" in step) return new Promise(() => undefined);
        request.onTextDelta(step.text);
        return Promise.resolve({
          text: step.text,
          usage: { inputTokens: null, outputTokens: null, costUsd: null, reasoningTokens: null },
          model: "fake",
          reasoningText: "",
          finishReason: "stop",
        });
      },
      listModels: () => Promise.resolve(["fake"]),
    },
  };
}

const provider: ProviderConfig = {
  id: "fake",
  name: "Fake",
  protocol: "openai-chat",
  baseUrl: "http://127.0.0.1:9/v1",
  authStyle: "none",
  requiresKey: false,
  model: "fake",
  extraHeaders: {},
  capabilities: { streaming: true, structuredOutput: "json-schema", modelList: false, usage: true },
};

function inputFor(
  llm: LlmPort,
  events: GenerationEvent[],
  overrides: Partial<GenerationInput> = {},
): GenerationInput {
  return {
    llm,
    provider,
    apiKey: null,
    prompt: "plot a sine wave",
    currentScene: null,
    sliderValues: null,
    templateHint: null,
    templateCatalog: [],
    history: [],
    decisionHooks: null,
    expressionChecker: null,
    pythonSandbox: null,
    signal: null,
    timeoutMs: null,
    fetchFn: () => Promise.reject(new Error("no fetch in tests")),
    onEvent: (event) => events.push(event),
    ...overrides,
  };
}

const sceneJson = JSON.stringify(EXAMPLE_SCENE_ENVELOPE);

describe("generateScene control paths", () => {
  it("cancel via external signal resolves cancelled, even if llm hangs", async () => {
    const { llm } = fakeLlm([{ hang: true }]);
    const controller = new AbortController();
    const pending = generateScene(inputFor(llm, [], { signal: controller.signal }));
    setTimeout(() => controller.abort(), 10);
    const result = await pending;
    expect(result.kind).toBe("cancelled");
    expect(result.state).toBe("cancelled");
  });

  it("timeout resolves as error after timeoutMs", async () => {
    const { llm } = fakeLlm([{ hang: true }]);
    const result = await generateScene(inputFor(llm, [], { timeoutMs: 20 }));
    expect(result.kind).toBe("error");
    expect(result.text).toContain("timed out");
    expect(result.attempts).toBe(1);
  });

  it("provider errors fail immediately without repair", async () => {
    const { llm, requests } = fakeLlm([{ error: new LlmError("http", "HTTP 500", 500) }]);
    const result = await generateScene(inputFor(llm, []));
    expect(result).toMatchObject({ kind: "error", text: "HTTP 500", attempts: 1 });
    expect(requests).toHaveLength(1);
  });

  it("guard refusal stops before any model call", async () => {
    const { llm, requests } = fakeLlm([{ text: sceneJson }]);
    const result = await generateScene(
      inputFor(llm, [], {
        decisionHooks: {
          ...NO_DECISION_HOOKS,
          guard: () => Promise.resolve({ allowed: false, reason: "injection", log: null }),
        },
      }),
    );
    expect(result).toMatchObject({ kind: "error", text: "injection", attempts: 0 });
    expect(requests).toHaveLength(0);
  });
});
