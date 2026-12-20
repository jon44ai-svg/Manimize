import { artifactFromScene, parseScene, type Artifact, type Scene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import type { ValidateOptions } from "./envelope.js";
import { EXAMPLE_ARTIFACT_ENVELOPE } from "./prompt-examples.js";
import { validateEnvelope } from "./validate-output.js";

const AT = "2026-12-20T09:00:00.000Z";

function scene(id: string, title: string): Scene {
  const size = { width: 960, height: 540 };
  const timeline = { duration: 6, tracks: [] };
  const nodes = [{ kind: "axes", id: "axes", xRange: [-5, 5], yRange: [-3, 3] }];
  return parseScene({ version: 1, id, title, size, timeline, nodes });
}

function options(currentArtifact: Artifact | null): ValidateOptions {
  const currentScene = scene("sine", "Sine");
  return { currentScene, currentArtifact, expressionChecker: null, repairBaseScene: null };
}

describe("artifact envelope", () => {
  it("parses the few-shot example and fills bookkeeping fields", () => {
    const result = validateEnvelope(EXAMPLE_ARTIFACT_ENVELOPE, options(null));
    expect(result.ok).toBe(true);
    if (!result.ok || result.envelope.kind !== "artifact") return;
    const { artifact } = result.envelope;
    expect(artifact.id).toBe("sine-vs-cosine");
    expect(artifact.blocks.map((block) => block.kind)).toEqual([
      "text",
      "diagram",
      "text",
      "diagram",
    ]);
    expect(artifact.artifactPrompt).toContain("identical axes");
    expect(artifact.metadata.createdAt.length).toBeGreaterThan(0);
  });

  it("infers the kind from shape and fills missing block ids", () => {
    const result = validateEnvelope(
      {
        artifact: {
          title: "Solo",
          blocks: [{ kind: "diagram", scene: scene("solo", "Solo") }],
        },
      },
      options(null),
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.envelope.kind === "artifact") {
      expect(result.envelope.artifact.blocks[0]?.id).toBe("block-1");
      expect(result.envelope.artifact.artifactPrompt).toBe("");
    }
  });

  it("rejects text-only artifacts and invalid diagram scenes", () => {
    const textOnly = validateEnvelope(
      {
        kind: "artifact",
        artifact: { title: "Notes", blocks: [{ kind: "text", id: "t", markdown: "hi" }] },
      },
      options(null),
    );
    expect(textOnly.ok).toBe(false);
    const badScene = validateEnvelope(
      {
        kind: "artifact",
        artifact: {
          title: "Bad",
          blocks: [{ kind: "diagram", id: "d", scene: { version: 2 } }],
        },
      },
      options(null),
    );
    expect(badScene.ok).toBe(false);
    if (!badScene.ok) {
      expect(badScene.issues[0]?.path).toContain("artifact.blocks[0].scene");
    }
  });
});

describe("artifact-patch envelope", () => {
  const current = (): Artifact => artifactFromScene(scene("sine", "Sine"), { at: AT });

  it("applies add-text, add-diagram, move, edit and prompt ops in order", () => {
    const result = validateEnvelope(
      {
        kind: "artifact-patch",
        note: "Expanded",
        ops: [
          { op: "add-text", blockId: "intro", markdown: "First, sine.", index: 0 },
          { op: "add-diagram", blockId: "cosine", scene: scene("cosine", "Cosine") },
          { op: "add-text", blockId: "bridge", markdown: "Then cosine.", index: 2 },
          { op: "edit-text", blockId: "intro", markdown: "First, the sine wave." },
          { op: "set-artifact-prompt", artifactPrompt: "Identical axes." },
          { op: "move-block", blockId: "cosine", index: 3 },
        ],
      },
      options(current()),
    );
    expect(result.ok).toBe(true);
    if (!result.ok || result.envelope.kind !== "artifact-patch") return;
    const blockIds = result.envelope.artifact.blocks.map((block) => block.id);
    expect(blockIds).toEqual(["intro", "diagram-1", "bridge", "cosine"]);
    expect(result.envelope.artifact.artifactPrompt).toBe("Identical axes.");
    expect(result.envelope.ops).toHaveLength(6);
  });

  it("rejects without a current artifact, unknown blocks and last-diagram removal", () => {
    const noCurrent = validateEnvelope(
      { kind: "artifact-patch", ops: [{ op: "add-text", blockId: "t", markdown: "x" }] },
      options(null),
    );
    expect(noCurrent.ok).toBe(false);
    if (!noCurrent.ok) expect(noCurrent.issues[0]?.code).toBe("missing_artifact");

    const unknown = validateEnvelope(
      { kind: "artifact-patch", ops: [{ op: "remove-block", blockId: "nope" }] },
      options(current()),
    );
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issues[0]?.path).toBe("ops[0]");

    const lastDiagram = validateEnvelope(
      {
        kind: "artifact-patch",
        ops: [
          { op: "add-text", blockId: "t", markdown: "x" },
          { op: "remove-block", blockId: "diagram-1" },
        ],
      },
      options(current()),
    );
    expect(lastDiagram.ok).toBe(false);
  });
});

describe("backward compatibility", () => {
  it("scene, patch, explain and clarify still parse without artifact options", () => {
    const legacy: ValidateOptions = {
      currentScene: scene("sine", "Sine"),
      expressionChecker: null,
      repairBaseScene: null,
    };
    expect(validateEnvelope({ kind: "scene", scene: scene("a", "A") }, legacy).ok).toBe(true);
    const patch = { kind: "patch", ops: [{ op: "replace", path: "/title", value: "B" }] };
    expect(validateEnvelope(patch, legacy).ok).toBe(true);
    expect(validateEnvelope({ kind: "explain", text: "words" }, legacy).ok).toBe(true);
    expect(validateEnvelope({ kind: "clarify", text: "which?" }, legacy).ok).toBe(true);
  });
});
