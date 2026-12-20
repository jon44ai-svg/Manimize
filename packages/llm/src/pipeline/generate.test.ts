import { validateScene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { tokenUsage } from "../providers/usage.js";
import type { ChatRequest, LlmPort, ProviderConfig } from "../types.js";
import { generateScene } from "./generate.js";
import type { GenerationEvent, GenerationInput } from "./generation-types.js";
import { EXAMPLE_PATCH_ENVELOPE, EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";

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
        usage: { inputTokens: 10, outputTokens: 5, costUsd: 0.001, reasoningTokens: 2 },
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

function exampleScene() {
  const result = validateScene(EXAMPLE_SCENE_ENVELOPE.scene);
  if (!result.ok) throw new Error("fixture");
  return result.scene;
}

describe("generateScene", () => {
  it("happy scene: status walk, usage, done event, no schema in prompt-only", async () => {
    const { llm, requests } = fakeLlm([{ deltas: [sceneJson] }]);
    const events: GenerationEvent[] = [];
    const result = await generateScene(inputFor(llm, events));
    expect(result.kind).toBe("scene");
    expect(result.scene?.id).toBe("sine-wave");
    expect(result.attempts).toBe(1);
    expect(result.usage).toEqual(tokenUsage(10, 5, 0.001, 2));
    expect(result.state).toBe("done");
    expect(requests[0]?.jsonSchema).toBeNull();
    const states = events.flatMap((e) => (e.type === "status" ? [e.state] : []));
    expect(states).toEqual(["guarding", "routing", "generating", "validating", "quality", "done"]);
    expect(events.some((e) => e.type === "done")).toBe(true);
  });

  it("patch edit applies to the current scene", async () => {
    const { llm } = fakeLlm([{ deltas: [JSON.stringify(EXAMPLE_PATCH_ENVELOPE)] }]);
    const result = await generateScene(
      inputFor(llm, [], { currentScene: exampleScene(), prompt: "make it gold" }),
    );
    expect(result.kind).toBe("patch");
    expect(result.scene?.nodes).toHaveLength(4);
    expect(result.ops).toHaveLength(3);
    expect(result.text).toContain("gold");
  });

  it("repairs invalid output by feeding issues back, then succeeds", async () => {
    const { llm, requests } = fakeLlm([
      { deltas: ['{"kind":"scene","scene":{"version":1}}'] },
      { deltas: [sceneJson] },
    ]);
    const result = await generateScene(inputFor(llm, []));
    expect(result.kind).toBe("scene");
    expect(result.attempts).toBe(2);
    // Repair loop accumulates every call, cost and reasoning included.
    expect(result.usage).toEqual(tokenUsage(20, 10, 0.002, 4));
    const repairTurn = requests[1]?.messages.at(-1);
    expect(repairTurn?.content).toContain("failed validation");
  });

  it("non-converging repairs stop early: error kind, raw output, issues, budgetStop", async () => {
    const bad = { deltas: ["not json"] };
    const { llm } = fakeLlm([bad, bad, bad, bad, bad]);
    const events: GenerationEvent[] = [];
    const result = await generateScene(inputFor(llm, events));
    expect(result.kind).toBe("error");
    // Same error class twice in a row stops the loop instead of burning
    // all 4 attempts (Jo, 2026-12-20).
    expect(result.attempts).toBe(2);
    expect(result.budgetStop?.reason).toBe("non-converging");
    expect(result.budgetStop?.suggestedActions.length).toBeGreaterThan(0);
    expect(events.some((e) => e.type === "budget-stop")).toBe(true);
    expect(result.rawLastOutput).toBe("not json");
    expect(result.issues.length).toBeGreaterThan(0);
    expect(result.state).toBe("failed");
    expect(events.some((e) => e.type === "error")).toBe(true);
  });
});
