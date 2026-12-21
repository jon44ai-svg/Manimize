import { artifactFromScene, parseScene, type Artifact } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import type { ValidateOptions } from "./envelope.js";
import { envelopeJsonSchema } from "./schema-json.js";
import { validateEnvelope } from "./validate-output.js";

/* Narration carriage. NEW-SCHEMA: ir text blocks lack narration here, so
 * the applied artifact drops it; op/envelope carriage is asserted. */

const AT = "2026-12-21T09:00:00.000Z";
const SCRIPT = "First, watch the sine wave. It starts at zero and climbs.";

function currentArtifact(): Artifact {
  const scene = parseScene({
    version: 1,
    id: "sine",
    title: "Sine",
    size: { width: 960, height: 540 },
    timeline: { duration: 6, tracks: [] },
    nodes: [{ kind: "axes", id: "axes", xRange: [-5, 5], yRange: [-3, 3] }],
  });
  return artifactFromScene(scene, { at: AT });
}

function options(): ValidateOptions {
  return {
    currentScene: null,
    currentArtifact: currentArtifact(),
    expressionChecker: null,
    repairBaseScene: null,
  };
}

describe("artifact-patch narration", () => {
  it("add-text/edit-text ops carry narration", () => {
    const result = validateEnvelope(
      {
        kind: "artifact-patch",
        ops: [
          { op: "add-text", blockId: "intro", markdown: "Sine.", narration: SCRIPT, index: 0 },
          { op: "edit-text", blockId: "intro", markdown: "Sine wave.", narration: SCRIPT },
          { op: "add-text", blockId: "plain", markdown: "No script." },
        ],
      },
      options(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok || result.envelope.kind !== "artifact-patch") return;
    const ops = result.envelope.ops;
    expect(ops[0]).toMatchObject({ op: "add-text", narration: SCRIPT });
    expect(ops[1]).toMatchObject({ op: "edit-text", narration: SCRIPT });
    expect(ops[2]).toMatchObject({ op: "add-text", narration: null });
  });

  it("empty narration is dropped as an auto-fix, over-cap is an issue", () => {
    const empty = validateEnvelope(
      {
        kind: "artifact-patch",
        ops: [{ op: "add-text", blockId: "t", markdown: "x", narration: "  " }],
      },
      options(),
    );
    expect(empty.ok).toBe(true);
    expect(empty.autoFixes.map((fix) => fix.kind)).toContain("token-fixed");

    const overCap = validateEnvelope(
      {
        kind: "artifact-patch",
        ops: [{ op: "add-text", blockId: "t", markdown: "x", narration: "word ".repeat(500) }],
      },
      options(),
    );
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) expect(overCap.issues[0]?.path).toBe("ops[0].narration");
  });
});

describe("artifact envelope narration", () => {
  const diagram = {
    kind: "diagram",
    id: "main",
    scene: {
      version: 1,
      id: "sine",
      title: "Sine",
      size: { width: 960, height: 540 },
      timeline: { duration: 6, tracks: [] },
      nodes: [{ kind: "axes", id: "axes", xRange: [-5, 5], yRange: [-3, 3] }],
    },
  };

  it("valid narration passes; non-string narration is rejected", () => {
    const ok = validateEnvelope(
      {
        kind: "artifact",
        artifact: {
          title: "Narrated",
          blocks: [{ kind: "text", id: "intro", markdown: "Sine.", narration: SCRIPT }, diagram],
        },
      },
      options(),
    );
    expect(ok.ok).toBe(true);

    const bad = validateEnvelope(
      {
        kind: "artifact",
        artifact: {
          title: "Narrated",
          blocks: [{ kind: "text", id: "intro", markdown: "Sine.", narration: 42 }, diagram],
        },
      },
      options(),
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.issues[0]?.path).toContain("narration");
  });

  it("JSON schema advertises narration on text blocks and ops", () => {
    expect(JSON.stringify(envelopeJsonSchema)).toContain('"narration"');
  });
});
