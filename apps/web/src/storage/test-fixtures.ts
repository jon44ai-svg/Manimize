import { artifactFromScene, parseScene, type Scene } from "@manimize/ir";
import type { DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import type { AppSettings, ChatProject, StorageLike } from "./types.js";

/** Shared fixtures for storage tests (not shipped in the app bundle graph). */

export class FakeStorage implements StorageLike {
  readonly entries = new Map<string, string>();
  getItem(key: string): string | null {
    return this.entries.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }
  removeItem(key: string): void {
    this.entries.delete(key);
  }
  /** Everything persisted, for asserting where key material landed. */
  dump(): string {
    return [...this.entries.values()].join("\n");
  }
}

export const providerFixture: ProviderConfig = {
  id: "openai",
  name: "OpenAI",
  protocol: "openai-chat",
  baseUrl: "https://api.openai.com/v1",
  authStyle: "bearer",
  requiresKey: true,
  model: "gpt-test",
  capabilities: {
    streaming: true,
    structuredOutput: "json-schema",
    modelList: true,
    usage: true,
  },
  extraHeaders: {},
};

export const decisionFixture: DecisionProviderConfig = {
  id: "jev",
  name: "TypeSafe Jev",
  baseUrl: "https://api.typesafe.ai",
  path: "/v1/systemone",
  model: "jev-test",
  requiresKey: true,
};

export const settingsFixture: AppSettings = {
  customUserPrompt: "Prefer dark scenes.",
  providers: [providerFixture],
  selectedProviderId: "openai",
  decisionProvider: decisionFixture,
  decisionEnabled: true,
};

export function sceneFixture(title: string): Scene {
  return parseScene({
    version: 1,
    id: "scene-1",
    title,
    size: { width: 800, height: 600 },
    timeline: { duration: 4, tracks: [] },
    nodes: [{ kind: "circle", id: "bob", radius: 1 }],
  });
}

export function projectFixture(): ChatProject {
  const scene = sceneFixture("Pendulum");
  return {
    id: "project-1",
    title: "Pendulum chat",
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T01:00:00.000Z",
    messages: [
      {
        id: "m1",
        role: "user",
        content: "draw a pendulum",
        at: "2026-12-19T00:00:00.000Z",
        usage: null,
        scene: null,
        artifact: null,
        python: null,
        turn: null,
      },
      {
        id: "m2",
        role: "assistant",
        content: "done",
        at: "2026-12-19T00:01:00.000Z",
        usage: { inputTokens: 10, outputTokens: 5, costUsd: null, reasoningTokens: null },
        scene: null,
        artifact: null,
        python: null,
        turn: {
          outcome: "scene",
          attempts: 1,
          elapsedMs: 1200,
          providerLabel: "OpenAI · gpt-test",
          detail: ["Generating…"],
        },
      },
    ],
    scene,
    artifact: artifactFromScene(scene, { at: "2026-12-19T01:00:00.000Z" }),
    snapshots: [{ hash: "abc123", scene, at: "2026-12-19T00:01:00.000Z" }],
    decisionLog: [
      {
        id: "d1",
        at: "2026-12-19T00:00:30.000Z",
        point: "intent-routing",
        source: "fallback",
        summary: "routed to scene",
        probabilities: { scene: 0.9 },
        latencyMs: 3,
        usage: null,
      },
    ],
    sliderValues: { length: 1.5 },
  };
}
