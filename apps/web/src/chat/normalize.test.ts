import { describe, expect, it } from "vitest";
import { mockModeFromSearch } from "./config";
import { scrubSecrets } from "./errors";
import { normalizeEvent, normalizeOutcome } from "./normalize";
import { normalizeProject, normalizeSettings } from "./normalizeStorage";
import { starterScene } from "./starterScene";

describe("normalizeOutcome", () => {
  it("accepts a scene outcome and revalidates the scene", () => {
    const outcome = normalizeOutcome({
      kind: "scene",
      scene: starterScene(),
      usage: { inputTokens: 10, outputTokens: 20 },
      attempts: 3,
      issues: [{ path: "nodes[0]", message: "bad radius" }],
      templateHint: "function-plot",
      decisionLog: [
        {
          id: "d1",
          at: "2026-12-19T00:00:00Z",
          point: "template-ranking",
          source: "jev",
          summary: "function-plot 0.8",
          probabilities: { "function-plot": 0.8 },
          latencyMs: 42,
        },
      ],
    });
    expect(outcome.kind).toBe("scene");
    expect(outcome.scene?.id).toBe("starter-scene");
    // Old llm usage shape adapts to the frozen TokenUsage view with nulls.
    expect(outcome.usage).toEqual({
      inputTokens: 10,
      outputTokens: 20,
      costUsd: null,
      reasoningTokens: null,
    });
    expect(outcome.attempts).toBe(3);
    expect(outcome.issues).toEqual(["nodes[0]: bad radius"]);
    expect(outcome.templateHint).toBe("function-plot");
    expect(outcome.decisionLog).toHaveLength(1);
  });

  it("degrades garbage to explicit nulls instead of throwing", () => {
    const outcome = normalizeOutcome({ kind: "scene", scene: { nope: true } });
    expect(outcome.scene).toBeNull();
    expect(normalizeOutcome(null).kind).toBe("unknown");
    expect(normalizeOutcome("text").decisionLog).toEqual([]);
  });
});

describe("normalizeEvent", () => {
  it("maps delta/status/decision spellings", () => {
    expect(normalizeEvent({ type: "text-delta", delta: "hi" })).toEqual({
      type: "text-delta",
      delta: "hi",
    });
    expect(normalizeEvent({ type: "status", state: "repairing" })).toEqual({
      type: "status",
      message: "Repairing scene…",
    });
    expect(
      normalizeEvent({
        type: "usage",
        attempt: 2,
        usage: { input_tokens: 7, output_tokens: 3, cost: 0.001, reasoning_tokens: 1 },
      }),
    ).toEqual({
      type: "usage",
      attempt: 2,
      usage: { inputTokens: 7, outputTokens: 3, costUsd: 0.001, reasoningTokens: 1 },
    });
    expect(normalizeEvent({ type: "mystery" })).toEqual({ type: "ignored" });
    expect(normalizeEvent(null)).toEqual({ type: "ignored" });
  });
});

describe("normalizeSettings / normalizeProject", () => {
  it("round-trips a settings view and rejects missing baseUrl", () => {
    const settings = normalizeSettings({
      provider: {
        id: "custom",
        name: "Local",
        protocol: "openai-chat",
        baseUrl: "http://127.0.0.1:11434/v1",
        authStyle: "none",
        requiresKey: false,
        model: "llama",
      },
      decisionEnabled: true,
      decisionProvider: {
        id: "custom",
        name: "Jev",
        baseUrl: "https://api.typesafe.ai",
        path: "/v1/systemone",
        model: "jev",
        requiresKey: true,
      },
      rememberKey: true,
    });
    expect(settings?.provider.model).toBe("llama");
    expect(settings?.rememberKey).toBe(true);
    expect(normalizeSettings({ provider: { id: "x" } })).toBeNull();
  });

  it("requires a valid scene in a project", () => {
    expect(normalizeProject({ scene: starterScene(), messages: [] })?.scene.id).toBe(
      "starter-scene",
    );
    expect(normalizeProject({ messages: [] })).toBeNull();
  });
});

describe("mockModeFromSearch", () => {
  it("preselects mock provider + same-host decision endpoint", () => {
    const mock = mockModeFromSearch("?mock=1");
    expect(mock?.provider.baseUrl).toBe("http://127.0.0.1:8799/v1");
    expect(mock?.provider.model).toBe("mock-1");
    expect(mock?.provider.requiresKey).toBe(false);
    expect(mock?.decisionProvider.baseUrl).toBe("http://127.0.0.1:8799");
    expect(mock?.decisionProvider.path).toBe("/v1/systemone");
  });

  it("honors mockBase and stays off without mock=1", () => {
    const mock = mockModeFromSearch("?mock=1&mockBase=http://localhost:9999/v1/");
    expect(mock?.provider.baseUrl).toBe("http://localhost:9999/v1");
    expect(mock?.decisionProvider.baseUrl).toBe("http://localhost:9999");
    expect(mockModeFromSearch("?mockBase=http://x/v1")).toBeNull();
  });
});

describe("scrubSecrets", () => {
  it("removes key material from displayed text", () => {
    expect(scrubSecrets("auth failed for sk-secret-123", ["sk-secret-123"])).toBe(
      "auth failed for •••",
    );
    expect(scrubSecrets("plain", [null, ""])).toBe("plain");
  });
});
