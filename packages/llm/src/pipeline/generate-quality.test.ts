import { describe, expect, it } from "vitest";
import { type ChatRequest, type LlmPort, type ProviderConfig } from "../types.js";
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

describe("generateScene quality + triage + schema", () => {
  it("quality hook triggers exactly one auto-repair", async () => {
    const { llm, requests } = fakeLlm([{ text: sceneJson }, { text: sceneJson }]);
    let qualityCalls = 0;
    const result = await generateScene(
      inputFor(llm, [], {
        decisionHooks: {
          ...NO_DECISION_HOOKS,
          quality: () => {
            qualityCalls += 1;
            return Promise.resolve({ score: 0.1, feedback: "label the axes", log: null });
          },
        },
      }),
    );
    expect(result.kind).toBe("scene");
    expect(result.attempts).toBe(2);
    expect(qualityCalls).toBe(1);
    expect(requests[1]?.messages.at(-1)?.content).toContain("label the axes");
  });

  it("repair triage give-up stops the loop early", async () => {
    const { llm } = fakeLlm([{ text: "junk" }, { text: sceneJson }]);
    const result = await generateScene(
      inputFor(llm, [], {
        decisionHooks: {
          ...NO_DECISION_HOOKS,
          repairTriage: () => Promise.resolve({ action: "give-up", log: null }),
        },
      }),
    );
    expect(result.kind).toBe("error");
    expect(result.attempts).toBe(1);
  });

  it("passes the envelope schema in json-schema mode", async () => {
    const { llm, requests } = fakeLlm([{ text: sceneJson }]);
    await generateScene(inputFor(llm, []));
    expect(requests[0]?.jsonSchema).not.toBeNull();
    expect(requests[0]?.schemaName).toBe("manimize_envelope");
  });
});
