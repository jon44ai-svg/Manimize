import { createMockPythonSandbox, pythonError } from "@manimize/manim-shim";
import { describe, expect, it } from "vitest";
import type { ChatRequest, LlmPort, ProviderConfig } from "../types.js";
import { generateScene } from "./generate.js";
import type { GenerationEvent, GenerationInput } from "./generation-types.js";
import { EXAMPLE_PYTHON_ENVELOPE, EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";
import { buildSystemPrompt } from "./prompt.js";
import { envelopeJsonSchemaFor } from "./schema-json.js";
import { validateEnvelope } from "./validate-output.js";

/** Python envelope routing: sandbox execution + repair-loop feedback. */

function fakeLlm(outputs: readonly string[]): { llm: LlmPort; requests: ChatRequest[] } {
  const queue = [...outputs];
  const requests: ChatRequest[] = [];
  const llm: LlmPort = {
    complete: (request) => {
      requests.push(request);
      const text = queue.shift();
      if (text === undefined) return Promise.reject(new Error("fake llm exhausted"));
      request.onTextDelta(text);
      return Promise.resolve({
        text,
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
  capabilities: { streaming: true, structuredOutput: "json-schema", modelList: false, usage: true },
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
    prompt: "draw bars with a loop",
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

const pythonJson = JSON.stringify(EXAMPLE_PYTHON_ENVELOPE);
const sceneJson = JSON.stringify(EXAMPLE_SCENE_ENVELOPE);

describe("python envelope routing", () => {
  it("executes code in the sandbox and returns kind python with the scene", async () => {
    const mock = createMockPythonSandbox([{ scene: EXAMPLE_SCENE_ENVELOPE.scene }]);
    const { llm, requests } = fakeLlm([pythonJson]);
    const events: GenerationEvent[] = [];
    const result = await generateScene(inputFor(llm, events, { pythonSandbox: mock.port }));
    expect(result.kind).toBe("python");
    expect(result.scene?.id).toBe("sine-wave");
    expect(result.python?.status).toBe("ok");
    expect(result.python?.code).toContain("class Bars(Scene)");
    expect(mock.requests[0]?.code).toContain("LaggedStart");
    const pythonEvents = events.flatMap((e) => (e.type === "python" ? [e.status] : []));
    expect(pythonEvents).toEqual(["running", "ok"]);
    // Structured-output schema advertised the python variant.
    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain('"python"');
    expect(requests[0]?.messages[0]?.content).toContain('"kind":"python"');
  });

  it("feeds structured shim errors into the repair loop, then succeeds", async () => {
    const mock = createMockPythonSandbox([
      {
        error: pythonError("unsupported", "Unsupported in Manimize manim shim: Surface", {
          feature: "Surface",
          alternatives: ["Axes + axes.plot for 2D function graphs"],
        }),
      },
    ]);
    const { llm, requests } = fakeLlm([pythonJson, sceneJson]);
    const result = await generateScene(inputFor(llm, [], { pythonSandbox: mock.port }));
    expect(result.kind).toBe("scene");
    expect(result.attempts).toBe(2);
    expect(result.python?.status).toBe("error");
    const repairTurn = requests[1]?.messages.at(-1);
    expect(repairTurn?.content).toContain("[python:unsupported]");
    expect(repairTurn?.content).toContain("Axes + axes.plot");
  });

  it("without a sandbox, python repairs into a scene envelope", async () => {
    const { llm, requests } = fakeLlm([pythonJson, sceneJson]);
    const result = await generateScene(inputFor(llm, []));
    expect(result.kind).toBe("scene");
    expect(result.python?.status).toBe("unavailable");
    expect(requests[0]?.messages[0]?.content).not.toContain('"kind":"python"');
    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain('"python"');
    expect(requests[1]?.messages.at(-1)?.content).toContain("unavailable in this client");
  });

  it("validateEnvelope caps python code and requires non-empty code", () => {
    const options = { currentScene: null, expressionChecker: null, repairBaseScene: null };
    expect(validateEnvelope({ kind: "python", code: "  " }, options).ok).toBe(false);
    expect(validateEnvelope({ kind: "python", code: "x".repeat(20_001) }, options).ok).toBe(false);
    const good = validateEnvelope(EXAMPLE_PYTHON_ENVELOPE, options);
    expect(good.ok && good.envelope.kind).toBe("python");
  });

  it("prompt and schema advertise python only when enabled", () => {
    expect(buildSystemPrompt([], true)).toContain("ValueTracker");
    expect(buildSystemPrompt([], false)).not.toContain("ValueTracker");
    expect(JSON.stringify(envelopeJsonSchemaFor(true))).toContain('"python"');
    expect(JSON.stringify(envelopeJsonSchemaFor(false))).not.toContain('"python"');
  });
});
