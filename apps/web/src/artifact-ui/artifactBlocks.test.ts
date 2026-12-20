import { describe, expect, it } from "vitest";
import {
  appendDiagramBlock,
  appendTextBlock,
  diagramBlocks,
  moveBlock,
  removeBlock,
  renameDiagramBlock,
  replaceBlock,
  withArtifactPrompt,
  withArtifactTitle,
} from "./artifactBlocks";
import { sampleArtifact } from "./sampleArtifact";

function ids(artifact: ReturnType<typeof sampleArtifact>): string[] {
  return artifact.blocks.map((block) => block.id);
}

describe("artifact block transitions", () => {
  it("moves a block down and up, preserving untouched identity", () => {
    const artifact = sampleArtifact();
    const moved = moveBlock(artifact, "sample-intro", "down");
    expect(ids(moved).slice(0, 2)).toEqual(["sample-diagram-circle", "sample-intro"]);
    expect(moved.blocks[2]).toBe(artifact.blocks[2]);
    expect(ids(moveBlock(moved, "sample-intro", "up"))).toEqual(ids(artifact));
  });

  it("is a no-op at the edges and for unknown ids", () => {
    const artifact = sampleArtifact();
    expect(moveBlock(artifact, "sample-intro", "up")).toBe(artifact);
    expect(moveBlock(artifact, "sample-outro", "down")).toBe(artifact);
    expect(moveBlock(artifact, "missing", "down")).toBe(artifact);
    expect(removeBlock(artifact, "missing")).toBe(artifact);
  });

  it("removes and appends text/diagram blocks", () => {
    const artifact = sampleArtifact();
    const removed = removeBlock(artifact, "sample-middle");
    expect(ids(removed)).not.toContain("sample-middle");
    const withText = appendTextBlock(removed, "new-text");
    expect(withText.blocks.at(-1)).toMatchObject({ kind: "text", id: "new-text" });
    const scene = diagramBlocks(artifact)[0];
    if (scene?.kind !== "diagram") throw new Error("expected a diagram block");
    const withDiagram = appendDiagramBlock(withText, "new-diagram", scene.scene);
    expect(withDiagram.blocks.at(-1)).toMatchObject({ kind: "diagram", id: "new-diagram" });
    expect(diagramBlocks(withDiagram)).toHaveLength(3);
  });

  it("replaces one block and renames a diagram with its scene title", () => {
    const artifact = sampleArtifact();
    const edited = replaceBlock(artifact, {
      kind: "text",
      id: "sample-intro",
      markdown: "Edited",
    });
    expect(edited.blocks[0]).toMatchObject({ markdown: "Edited" });
    expect(edited.blocks[1]).toBe(artifact.blocks[1]);

    const diagram = artifact.blocks[1];
    if (diagram === undefined) throw new Error("expected a block");
    const renamed = renameDiagramBlock(diagram, "Renamed circle");
    expect(renamed.kind === "diagram" ? renamed.title : null).toBe("Renamed circle");
    expect(renamed.kind === "diagram" ? renamed.scene.title : null).toBe("Renamed circle");
    const text = artifact.blocks[0];
    if (text === undefined) throw new Error("expected a block");
    expect(renameDiagramBlock(text, "Nope")).toBe(text);
  });

  it("edits title and artifact prompt without touching blocks", () => {
    const artifact = sampleArtifact();
    const titled = withArtifactTitle(artifact, "New title");
    expect(titled.title).toBe("New title");
    expect(titled.blocks).toBe(artifact.blocks);
    expect(withArtifactPrompt(artifact, "Be visual.").prompt).toBe("Be visual.");
  });
});
