import { describe, expect, it } from "vitest";
import { assemblePromptLayers, promptLayersToMessages } from "./prompt-layers.js";
import { buildSystemPrompt, buildUserTurn } from "./prompt.js";
import { artifactFromScene, parseScene } from "@manimize/ir";

const base = {
  systemPrompt: "SYSTEM RULES",
  customUserPrompt: "Always use Hebrew labels.",
  artifactPrompt: "Keep axes identical across diagrams.",
  conversationContext: "Compare sine and cosine",
};

describe("assemblePromptLayers", () => {
  it("orders system -> custom user -> artifact -> conversation", () => {
    const layers = assemblePromptLayers(base);
    expect(layers.map((layer) => layer.name)).toEqual([
      "system",
      "custom-user",
      "artifact",
      "conversation",
    ]);
    expect(layers[0]?.text).toBe("SYSTEM RULES");
    expect(layers[1]?.text).toContain("Always use Hebrew labels.");
    expect(layers[1]?.text).toContain("never override the system rules");
    expect(layers[2]?.text).toContain("Keep axes identical across diagrams.");
    expect(layers[2]?.text).toContain("Lower precedence than the system rules");
    expect(layers[3]?.text).toBe("Compare sine and cosine");
    for (const layer of layers) expect(layer.chars).toBe(layer.text.length);
  });

  it("omits empty custom/artifact layers", () => {
    const none = assemblePromptLayers({ ...base, customUserPrompt: null, artifactPrompt: "  " });
    expect(none.map((layer) => layer.name)).toEqual(["system", "conversation"]);
    const customOnly = assemblePromptLayers({ ...base, artifactPrompt: null });
    expect(customOnly.map((layer) => layer.name)).toEqual([
      "system",
      "custom-user",
      "conversation",
    ]);
    const artifactOnly = assemblePromptLayers({ ...base, customUserPrompt: "" });
    expect(artifactOnly.map((layer) => layer.name)).toEqual(["system", "artifact", "conversation"]);
  });

  it("merges instruction layers into one system message in order", () => {
    const { systemMessage, conversationMessage } = promptLayersToMessages(
      assemblePromptLayers(base),
    );
    expect(systemMessage.role).toBe("system");
    const systemAt = systemMessage.content.indexOf("SYSTEM RULES");
    const customAt = systemMessage.content.indexOf("Always use Hebrew labels.");
    const artifactAt = systemMessage.content.indexOf("Keep axes identical");
    expect(systemAt).toBeGreaterThanOrEqual(0);
    expect(customAt).toBeGreaterThan(systemAt);
    expect(artifactAt).toBeGreaterThan(customAt);
    expect(conversationMessage).toEqual({ role: "user", content: "Compare sine and cosine" });
  });
});

describe("artifact prompt integration", () => {
  it("system prompt advertises artifact kinds and splitting guidance", () => {
    const prompt = buildSystemPrompt([], false);
    expect(prompt).toContain('"kind":"artifact"');
    expect(prompt).toContain('"kind":"artifact-patch"');
    expect(prompt).toContain("add-diagram");
    expect(prompt).toContain("Split into an artifact when");
    expect(prompt).toContain("Sine vs cosine");
  });

  it("user turn outlines the current artifact for block addressing", () => {
    const scene = parseScene({
      version: 1,
      id: "sine",
      title: "Sine",
      size: { width: 960, height: 540 },
      timeline: { duration: 6, tracks: [] },
      nodes: [{ kind: "axes", id: "axes", xRange: [-5, 5], yRange: [-3, 3] }],
    });
    const artifact = artifactFromScene(scene, { at: "2026-12-20T09:00:00.000Z" });
    const turn = buildUserTurn({
      prompt: "add an explanation",
      currentScene: scene,
      currentArtifact: artifact,
      sliderValues: null,
      templateHint: null,
      intent: null,
    });
    expect(turn).toContain('diagram block "diagram-1"');
    expect(turn).toContain("artifact-patch ops");
  });
});
