import { describe, expect, it } from "vitest";
import {
  addArtifactBlock,
  artifactFromScene,
  editTextBlock,
  firstDiagramScene,
  moveArtifactBlock,
  parseScene,
  removeArtifactBlock,
  replaceArtifactBlock,
  withArtifactPrompt,
  type Artifact,
  type Scene,
} from "./index.js";

const AT = "2026-12-20T09:00:00.000Z";
const LATER = "2026-12-20T10:00:00.000Z";

function scene(id: string, title: string): Scene {
  return parseScene({
    version: 1,
    id,
    title,
    size: { width: 960, height: 540 },
    timeline: { duration: 6, tracks: [] },
    nodes: [{ kind: "axes", id: "axes", xRange: [-5, 5], yRange: [-3, 3] }],
  });
}

function artifact(): Artifact {
  return {
    schemaVersion: 1,
    id: "waves",
    title: "Waves compared",
    artifactPrompt: "",
    blocks: [
      { kind: "text", id: "intro", markdown: "Two views." },
      { kind: "diagram", id: "sine", scene: scene("sine", "Sine wave") },
      { kind: "text", id: "bridge", markdown: "Now the pendulum." },
    ],
    metadata: { createdAt: AT, updatedAt: AT },
  };
}

describe("block operations", () => {
  it("adds, moves, edits and removes blocks purely", () => {
    const base = artifact();
    const added = addArtifactBlock(
      base,
      { kind: "text", id: "outro", markdown: "Done." },
      { at: LATER, index: 0 },
    );
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.artifact.blocks[0]?.id).toBe("outro");
    expect(added.artifact.metadata.updatedAt).toBe(LATER);
    expect(base.blocks).toHaveLength(3);

    const moved = moveArtifactBlock(added.artifact, "outro", 3, LATER);
    expect(moved.ok && moved.artifact.blocks[3]?.id).toBe("outro");
    const edited = editTextBlock(base, "intro", "New intro.", LATER);
    expect(edited.ok && edited.artifact.blocks[0]).toEqual({
      kind: "text",
      id: "intro",
      markdown: "New intro.",
    });
    const replaced = replaceArtifactBlock(
      base,
      { kind: "diagram", id: "sine", scene: scene("sine", "Sine v3") },
      LATER,
    );
    expect(replaced.ok && firstDiagramScene(replaced.artifact)?.title).toBe("Sine v3");
    const removed = removeArtifactBlock(base, "bridge", LATER);
    expect(removed.ok && removed.artifact.blocks).toHaveLength(2);
  });

  it("reports duplicate, unknown, index and last-block failures", () => {
    const base = artifact();
    expect(
      addArtifactBlock(base, { kind: "text", id: "intro", markdown: "x" }, { at: AT }),
    ).toEqual(expect.objectContaining({ ok: false, reason: "duplicate-block-id" }));
    expect(removeArtifactBlock(base, "nope", AT)).toEqual(
      expect.objectContaining({ ok: false, reason: "unknown-block" }),
    );
    expect(moveArtifactBlock(base, "intro", 99, AT)).toEqual(
      expect.objectContaining({ ok: false, reason: "index-out-of-range" }),
    );
    const single = artifactFromScene(scene("solo", "Solo"), { at: AT });
    expect(removeArtifactBlock(single, "diagram-1", AT)).toEqual(
      expect.objectContaining({ ok: false, reason: "last-block" }),
    );
    expect(withArtifactPrompt(base, "x".repeat(4_001), AT)).toEqual(
      expect.objectContaining({ ok: false, reason: "prompt-too-large" }),
    );
  });
});
