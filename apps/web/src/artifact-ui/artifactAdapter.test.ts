import { describe, expect, it } from "vitest";
import { artifactAdapter } from "./artifactAdapter";
import { sampleArtifact } from "./sampleArtifact";

describe("artifact adapter (core file format)", () => {
  it("previews diagram/text counts", () => {
    expect(artifactAdapter.previewArtifact(sampleArtifact())).toEqual({
      title: "Circles, explained",
      diagramCount: 2,
      textBlockCount: 3,
      blockCount: 5,
    });
  });

  it("serializes to a .manimize.json filename and round-trips", async () => {
    const artifact = sampleArtifact();
    const file = await artifactAdapter.serializeArtifactFile(artifact);
    expect(file.filename).toBe("circles-explained.manimize.json");
    const parsed = await artifactAdapter.parseArtifactFile(file.contents);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.artifact.title).toBe(artifact.title);
      expect(parsed.artifact.prompt).toBe(artifact.prompt);
      expect(parsed.preview).toEqual({
        title: artifact.title,
        diagramCount: 2,
        textBlockCount: 3,
        blockCount: 5,
      });
      const diagram = parsed.artifact.blocks.find((block) => block.kind === "diagram");
      expect(diagram?.kind === "diagram" ? diagram.scene.title : null).toBe("Unit circle");
    }
  });

  it("rejects non-JSON and JSON without blocks with a readable error", async () => {
    const notJson = await artifactAdapter.parseArtifactFile("not json {");
    expect(notJson.ok).toBe(false);
    if (!notJson.ok) expect(notJson.error.length).toBeGreaterThan(0);
    const noBlocks = await artifactAdapter.parseArtifactFile(JSON.stringify({ hello: 1 }));
    expect(noBlocks.ok).toBe(false);
    if (!noBlocks.ok) expect(noBlocks.error.length).toBeGreaterThan(0);
  });

  it("rejects a block that is neither valid text nor diagram", async () => {
    const bad = JSON.stringify({
      artifact: { title: "Bad", blocks: [{ kind: "diagram", id: "x", scene: { nope: true } }] },
    });
    const parsed = await artifactAdapter.parseArtifactFile(bad);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error.length).toBeGreaterThan(0);
  });

  it("accepts a bare artifact object without the envelope", async () => {
    const bare = JSON.stringify({
      schemaVersion: 1,
      id: "bare-1",
      title: "Bare",
      artifactPrompt: "",
      metadata: { createdAt: "2026-12-20T00:00:00.000Z", updatedAt: "2026-12-20T00:00:00.000Z" },
      blocks: [
        { kind: "text", id: "t1", markdown: "hi" },
        {
          kind: "diagram",
          id: "d1",
          scene: sampleArtifact().blocks.find((block) => block.kind === "diagram")?.scene,
        },
      ],
    });
    const parsed = await artifactAdapter.parseArtifactFile(bare);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.preview.textBlockCount).toBe(1);
  });
});

describe("artifact adapter prompt layers + gating", () => {
  it("lists prompt layers system -> custom -> artifact -> context with sizes", () => {
    const layers = artifactAdapter.promptLayers({
      customUserPrompt: "Be terse.",
      artifactPrompt: "Label radii.",
      contextPreview: "Show a circle",
    });
    expect(layers.map((layer) => layer.name)).toEqual([
      "System prompt",
      "Your custom prompt",
      "Artifact prompt",
      "Conversation context",
    ]);
    expect(layers[1]?.preview).toContain("Be terse.");
    expect(layers[1]?.chars).toBeGreaterThan(9);
    expect(layers[2]?.preview).toContain("Label radii.");
    expect(layers[3]?.preview).toBe("Show a circle");
  });

  it("marks empty layers instead of hiding them", () => {
    const layers = artifactAdapter.promptLayers({
      customUserPrompt: "",
      artifactPrompt: null,
      contextPreview: "",
    });
    expect(layers[1]?.chars).toBe(0);
    expect(layers[1]?.preview).toMatch(/empty/);
    expect(layers[2]?.preview).toMatch(/empty/);
    expect(layers[3]?.preview).toMatch(/empty/);
  });

  it("has no artifact outside the sample gate (no window in Node)", () => {
    expect(artifactAdapter.artifactForConversation("conv-1")).toBeNull();
    expect(artifactAdapter.artifactForConversation(null)).toBeNull();
  });

  it("mints unique block ids", () => {
    expect(artifactAdapter.newBlockId()).not.toBe(artifactAdapter.newBlockId());
  });
});
