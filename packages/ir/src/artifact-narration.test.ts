import { describe, expect, it } from "vitest";
import {
  hashArtifact,
  parseArtifactFile,
  serializeArtifactFile,
  validateArtifact,
  type Artifact,
} from "./index.js";

/** Wave 4: optional text-block `narration` (spoken script). */

const AT = "2026-12-21T09:00:00.000Z";

function artifact(narration: string | null): Artifact {
  return {
    schemaVersion: 1,
    id: "waves",
    title: "Waves",
    artifactPrompt: "",
    blocks: [
      narration === null
        ? { kind: "text", id: "intro", markdown: "Two views of a **wave**." }
        : { kind: "text", id: "intro", markdown: "Two views.", narration },
    ],
    metadata: { createdAt: AT, updatedAt: AT },
  };
}

describe("text block narration field", () => {
  it("accepts narration and keeps it through validation", () => {
    const result = validateArtifact(artifact("Say this out loud."));
    expect(result.ok).toBe(true);
    if (result.ok) {
      const block = result.artifact.blocks[0];
      expect(block?.kind === "text" ? block.narration : null).toBe("Say this out loud.");
    }
  });

  it("absent narration stays absent: no key, hash unchanged by validation", async () => {
    const original = artifact(null);
    const result = validateArtifact(original);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const block = result.artifact.blocks[0];
      expect(block !== undefined && "narration" in block).toBe(false);
      expect(await hashArtifact(result.artifact)).toBe(await hashArtifact(original));
    }
  });

  it("narration changes the content hash", async () => {
    expect(await hashArtifact(artifact("spoken"))).not.toBe(await hashArtifact(artifact(null)));
  });

  it("rejects narration over the cap and non-string narration", () => {
    expect(validateArtifact(artifact("x".repeat(20_001))).ok).toBe(false);
    const poisoned = {
      ...artifact(null),
      blocks: [{ kind: "text", id: "intro", markdown: "m", narration: 42 }],
    };
    expect(validateArtifact(poisoned).ok).toBe(false);
  });

  it("round-trips through the artifact file byte-stably", async () => {
    const text = await serializeArtifactFile(artifact("שלום, נתחיל."), AT);
    expect(text).toContain('"narration": "שלום, נתחיל."');
    const parsed = await parseArtifactFile(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.warnings).toEqual([]);
      expect(await serializeArtifactFile(parsed.artifact, AT)).toBe(text);
    }
  });

  it("pre-narration files (no narration key) still import cleanly", async () => {
    const text = await serializeArtifactFile(artifact(null), AT);
    expect(text).not.toContain("narration");
    const parsed = await parseArtifactFile(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.warnings).toEqual([]);
  });
});
