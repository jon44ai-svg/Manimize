import { describe, expect, it } from "vitest";
import type { ChatRequest, LlmPort, ProviderConfig } from "../types.js";
import { generateScene } from "./generate.js";
import type { GenerationEvent, GenerationInput } from "./generation-types.js";
import { EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";

type Step =
  | { readonly deltas: readonly string[] }
  | { readonly error: Error }
  | { readonly hang: true };

function fakeLlm(steps: readonly Step[]): { llm: LlmPort; requests: ChatRequest[] } {
  const queue = [...steps];
  const requests: ChatRequest[] = [];
  const llm: LlmPort = {
    complete: (request) => {
      requests.push(request);
      const step = queue.shift();
      if (step === undefined) return Promise.reject(new Error("fake llm exhausted"));
      if ("error" in step) return Promise.reject(step.error);
      if ("hang" in step) {
        return new Promise((_, reject) => {
          request.signal.addEventListener("abort", () => reject(new Error("aborted")), {
            once: true,
          });
        });
      }
      for (const delta of step.deltas) request.onTextDelta(delta);
      return Promise.resolve({
        text: step.deltas.join(""),
        usage: { inputTokens: 10, outputTokens: 5, costUsd: null, reasoningTokens: null },
        model: "fake",
        reasoningText: "",
        finishReason: "stop",
      });
    },
    listModels: () => Promise.resolve(["fake"]),
  };
  return { llm, requests };
}

const provider: ProviderConfig = {
  id: "fake",
  name: "Fake",
  protocol: "openai-chat",
  baseUrl: "http://127.0.0.1:9/v1",
  authStyle: "none",
  requiresKey: false,
  model: "fake",
  capabilities: { streaming: true, structuredOutput: "prompt-only", modelList: false, usage: true },
  extraHeaders: {},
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
    fetchFn: () => Promise.reject(new Error("no fetch in tests")),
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
    onEvent: (event) => events.push(event),
    ...overrides,
  };
}

const sceneJson = JSON.stringify(EXAMPLE_SCENE_ENVELOPE);

describe("generateScene streaming + caps", () => {
  it("explain-only envelope passes through", async () => {
    const { llm } = fakeLlm([{ deltas: ['{"kind":"explain","text":"because calculus"}'] }]);
    const result = await generateScene(inputFor(llm, []));
    expect(result).toMatchObject({ kind: "explain", text: "because calculus", scene: null });
  });

  it("emits a valid partial scene mid-stream, never an invalid one", async () => {
    const cut = sceneJson.indexOf('"id":"label"') - 1;
    const { llm } = fakeLlm([{ deltas: [sceneJson.slice(0, cut), sceneJson.slice(cut)] }]);
    const events: GenerationEvent[] = [];
    const result = await generateScene(inputFor(llm, events));
    expect(result.kind).toBe("scene");
    const partials = events.flatMap((e) => (e.type === "partial-scene" ? [e.scene] : []));
    expect(partials.length).toBeGreaterThanOrEqual(1);
    expect(partials[0]?.nodes.map((node) => node.id)).toEqual(["axes", "curve"]);
  });

  it("caps rejection is fed back as a repair issue", async () => {
    const capped = structuredClone(EXAMPLE_SCENE_ENVELOPE);
    capped.scene.timeline.duration = 999;
    const { llm, requests } = fakeLlm([
      { deltas: [JSON.stringify(capped)] },
      { deltas: [sceneJson] },
    ]);
    const result = await generateScene(inputFor(llm, []));
    expect(result.kind).toBe("scene");
    expect(requests[1]?.messages.at(-1)?.content).toContain("over the cap");
  });
});
