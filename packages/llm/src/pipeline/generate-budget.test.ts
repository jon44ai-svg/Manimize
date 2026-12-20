import { describe, expect, it } from "vitest";
import { createReliabilityStore } from "../reliability.js";
import { LlmError, type ChatRequest, type LlmPort, type ProviderConfig } from "../types.js";
import { generateScene } from "./generate.js";
import type { GenerationInput } from "./generation-types.js";
import { isObject, type JsonObject } from "./json-value.js";
import { EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";

const provider: ProviderConfig = {
  id: "openrouter",
  name: "OpenRouter",
  protocol: "openai-chat",
  baseUrl: "https://openrouter.ai/api/v1",
  authStyle: "bearer",
  requiresKey: true,
  model: "deepseek/deepseek-v4.1-flash",
  capabilities: { streaming: true, structuredOutput: "json-schema", modelList: true, usage: true },
  extraHeaders: {},
};

type Step = { readonly text: string } | { readonly error: Error };

function fakeLlm(steps: readonly Step[]): { llm: LlmPort; requests: ChatRequest[] } {
  const queue = [...steps];
  const requests: ChatRequest[] = [];
  const llm: LlmPort = {
    complete: (request) => {
      requests.push(request);
      const step = queue.shift();
      if (step === undefined) return Promise.reject(new Error("fake llm exhausted"));
      if ("error" in step) return Promise.reject(step.error);
      request.onTextDelta(step.text);
      return Promise.resolve({
        text: step.text,
        usage: { inputTokens: 30_000, outputTokens: 2_000, costUsd: 0.01, reasoningTokens: 500 },
        model: provider.model,
        reasoningText: "",
        finishReason: "stop",
      });
    },
    listModels: () => Promise.resolve([provider.model]),
  };
  return { llm, requests };
}

function inputFor(llm: LlmPort, overrides: Partial<GenerationInput> = {}): GenerationInput {
  return {
    llm,
    provider,
    apiKey: "test-key",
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
    reliabilityStore: createReliabilityStore(null),
    onEvent: () => undefined,
    ...overrides,
  };
}

const sceneJson = JSON.stringify(EXAMPLE_SCENE_ENVELOPE);
describe("generateScene budget + reliability", () => {
  it("token budget stops repairs; compact repair sends no schema", async () => {
    const invalid = JSON.stringify({ kind: "scene", scene: { version: 1, nodes: [{ id: "x" }] } });
    const { llm, requests } = fakeLlm([{ text: invalid }, { text: sceneJson }]);
    const result = await generateScene(
      inputFor(llm, { budget: { maxWallMs: 60_000, maxTotalTokens: 10_000, maxCostUsd: 1 } }),
    );
    expect(result.kind).toBe("error");
    expect(result.attempts).toBe(1);
    expect(result.budgetStop?.reason).toBe("tokens");
    expect(requests).toHaveLength(1);
  });

  it("unknown track target auto-fixes in one attempt, recorded as success", async () => {
    const parsed: unknown = JSON.parse(sceneJson);
    if (!isObject(parsed) || !isObject(parsed["scene"])) throw new Error("fixture shape");
    const envelope: JsonObject = parsed;
    const scene = envelope["scene"];
    const timeline = isObject(scene) ? scene["timeline"] : null;
    const tracks =
      isObject(timeline) && Array.isArray(timeline["tracks"]) ? timeline["tracks"] : [];
    const track = tracks.filter(isObject)[0];
    if (track !== undefined) track["targetId"] = "tex-label";
    const store = createReliabilityStore(null);
    const { llm } = fakeLlm([{ text: JSON.stringify(envelope) }]);
    const result = await generateScene(inputFor(llm, { reliabilityStore: store }));
    expect(result.kind).toBe("scene");
    expect(result.attempts).toBe(1);
    expect(result.autoFixes.map((fix) => fix.kind)).toContain("reference-retargeted");
    expect(result.budgetStop).toBeNull();
    expect(store.lookup(provider, provider.model)?.successes).toBe(1);
  });

  it("empty/length failure counts usage and records the outcome", async () => {
    const store = createReliabilityStore(null);
    const error = new LlmError(
      "bad_response",
      "OpenRouter streamed no completion text (finish reason: length; reasoning-only output)",
      null,
      { inputTokens: 12_000, outputTokens: 8_192, costUsd: 0.02, reasoningTokens: 8_192 },
    );
    const { llm } = fakeLlm([{ error }]);
    const result = await generateScene(inputFor(llm, { reliabilityStore: store }));
    expect(result.kind).toBe("error");
    expect(result.usage.inputTokens).toBe(12_000);
    expect(result.usage.costUsd).toBe(0.02);
    expect(store.lookup(provider, provider.model)?.lastOutcome).toBe("length");
  });

  it("repair call is compact: no schema, fragment-sized prompt", async () => {
    const broken = JSON.stringify({
      kind: "scene",
      scene: {
        version: 1,
        id: "s",
        title: "S",
        size: { width: 800, height: 600 },
        timeline: { duration: 4, tracks: [] },
        nodes: [{ id: "p", kind: "plot", expression: "sin(q * x)", domain: [-3, 3] }],
        parameters: [{ id: "q", label: "q", kind: "number", min: 2, max: 1, default: 5 }],
      },
    });
    const { llm, requests } = fakeLlm([{ text: broken }, { text: sceneJson }]);
    const result = await generateScene(
      inputFor(llm, { expressionChecker: (expression) => !expression.includes("sin(q") }),
    );
    expect(result.kind).toBe("scene");
    expect(result.attempts).toBe(2);
    expect(requests[0]?.jsonSchema).not.toBeNull();
    expect(requests[1]?.jsonSchema).toBeNull();
    const repairChars = (requests[1]?.messages ?? []).reduce(
      (sum, message) => sum + message.content.length,
      0,
    );
    const firstChars = (requests[0]?.messages ?? []).reduce(
      (sum, message) => sum + message.content.length,
      0,
    );
    expect(repairChars).toBeLessThan(firstChars);
  });
});
