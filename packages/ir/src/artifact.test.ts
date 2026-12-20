import { describe, expect, it } from "vitest";
import {
  artifactBlockCounts,
  artifactFromScene,
  artifactWithScene,
  firstDiagramScene,
  hashArtifact,
  parseScene,
  validateArtifact,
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
    artifactPrompt: "Keep notation consistent.",
    blocks: [
      { kind: "text", id: "intro", markdown: "Two views of a wave." },
      { kind: "diagram", id: "sine", title: "Sine", scene: scene("sine", "Sine wave") },
      { kind: "text", id: "bridge", markdown: "Now the pendulum." },
      { kind: "diagram", id: "pendulum", scene: scene("pendulum", "Pendulum") },
    ],
    metadata: { createdAt: AT, updatedAt: AT },
  };
}

describe("validateArtifact", () => {
  it("accepts a multi-diagram artifact with text between diagrams", () => {
    const result = validateArtifact(artifact());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(artifactBlockCounts(result.artifact)).toEqual({
        blockCount: 4,
        diagramCount: 2,
        textCount: 2,
      });
      expect(firstDiagramScene(result.artifact)?.id).toBe("sine");
    }
  });

  it("rejects duplicate block ids, bad scenes and over-cap markdown", () => {
    const base = artifact();
    const duplicate = { ...base, blocks: [...base.blocks, base.blocks[0]] };
    const dupResult = validateArtifact(duplicate);
    expect(dupResult.ok).toBe(false);
    if (!dupResult.ok) {
      expect(dupResult.issues.some((issue) => issue.code === "duplicate_block_id")).toBe(true);
    }
    const badScene = {
      ...base,
      blocks: [{ kind: "diagram", id: "d", scene: { version: 2 } }],
    };
    expect(validateArtifact(badScene).ok).toBe(false);
    const longText = {
      ...base,
      blocks: [{ kind: "text", id: "t", markdown: "x".repeat(20_001) }],
    };
    expect(validateArtifact(longText).ok).toBe(false);
    expect(validateArtifact({ ...base, blocks: [] }).ok).toBe(false);
    expect(validateArtifact({ ...base, schemaVersion: 2 }).ok).toBe(false);
  });

  it("defaults a missing artifactPrompt and strips unknown fields", () => {
    const { artifactPrompt: _dropped, ...rest } = artifact();
    const result = validateArtifact({ ...rest, futureField: true });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.artifact.artifactPrompt).toBe("");
      expect("futureField" in result.artifact).toBe(false);
    }
  });
});

describe("migration and scene reconciliation", () => {
  it("migrates a single scene to a one-diagram artifact", () => {
    const migrated = artifactFromScene(scene("solo", "Solo"), { at: AT });
    expect(migrated.id).toBe("solo-artifact");
    expect(migrated.title).toBe("Solo");
    expect(migrated.blocks).toHaveLength(1);
    expect(validateArtifact(migrated).ok).toBe(true);
  });

  it("artifactWithScene creates, no-ops when unchanged, else replaces first diagram", () => {
    const solo = scene("solo", "Solo");
    const created = artifactWithScene(null, solo, AT);
    expect(artifactWithScene(created, solo, LATER)).toBe(created);
    const edited = artifactWithScene(created, scene("solo", "Solo edited"), LATER);
    expect(firstDiagramScene(edited)?.title).toBe("Solo edited");
    expect(edited.metadata.updatedAt).toBe(LATER);
    const multi = artifactWithScene(artifact(), scene("sine", "Sine v2"), LATER);
    expect(multi.blocks.map((block) => block.id)).toEqual(["intro", "sine", "bridge", "pendulum"]);
    expect(firstDiagramScene(multi)?.title).toBe("Sine v2");
  });

  it("hash ignores metadata timestamps but tracks content", async () => {
    const base = artifact();
    const retimed = { ...base, metadata: { createdAt: LATER, updatedAt: LATER } };
    expect(await hashArtifact(retimed)).toBe(await hashArtifact(base));
    const renamed = { ...base, title: "Other" };
    expect(await hashArtifact(renamed)).not.toBe(await hashArtifact(base));
  });
});
