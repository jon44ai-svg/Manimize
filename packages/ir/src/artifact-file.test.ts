import { describe, expect, it } from "vitest";
import {
  artifactFileName,
  artifactPreview,
  parseArtifactFile,
  parseScene,
  serializeArtifactFile,
  type Artifact,
} from "./index.js";

const AT = "2026-12-20T09:00:00.000Z";

type JsonRecord = Record<string, unknown>;
function recordOf(value: unknown): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("fixture");
  return value;
}
function blocksOf(file: JsonRecord): JsonRecord[] {
  const blocks = recordOf(file["artifact"])["blocks"];
  if (!Array.isArray(blocks)) throw new Error("fixture blocks");
  return blocks.map(recordOf);
}

function artifact(): Artifact {
  const scene = parseScene({
    version: 1,
    id: "sine",
    title: "Sine wave",
    size: { width: 960, height: 540 },
    timeline: { duration: 6, tracks: [] },
    nodes: [{ kind: "plot", id: "curve", expression: "sin(x)", domain: [-3, 3] }],
  });
  return {
    schemaVersion: 1,
    id: "waves",
    title: "Waves Compared!",
    artifactPrompt: "Keep notation consistent.",
    blocks: [
      { kind: "text", id: "intro", markdown: "About tokens and waves." },
      { kind: "diagram", id: "sine", scene },
      { kind: "text", id: "outro", markdown: "Done." },
    ],
    metadata: { createdAt: AT, updatedAt: AT },
  };
}

describe("artifact file round-trip", () => {
  it("serializes and parses back semantically and byte-stably", async () => {
    const original = artifact();
    const text = await serializeArtifactFile(original, AT);
    expect(text).toContain('"format": "manimize-artifact"');
    const parsed = await parseArtifactFile(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.warnings).toEqual([]);
    expect(parsed.artifact).toEqual(original);
    expect(parsed.preview).toEqual({
      id: "waves",
      title: "Waves Compared!",
      blockCount: 3,
      diagramCount: 1,
      textCount: 2,
      hasArtifactPrompt: true,
      createdAt: AT,
      updatedAt: AT,
    });
    expect(await serializeArtifactFile(parsed.artifact, AT)).toBe(text);
  });

  it("names files by slug and previews counts", () => {
    expect(artifactFileName(artifact())).toBe("waves-compared.manimize.json");
    expect(artifactPreview(artifact()).diagramCount).toBe(1);
  });

  it("warns but imports on hash mismatch or missing hash", async () => {
    const text = await serializeArtifactFile(artifact(), AT);
    const edited = text.replace("Waves Compared!", "Waves Edited!");
    const mismatch = await parseArtifactFile(edited);
    expect(mismatch.ok).toBe(true);
    if (mismatch.ok) {
      expect(mismatch.artifact.title).toBe("Waves Edited!");
      expect(mismatch.warnings.some((warning) => warning.includes("hash mismatch"))).toBe(true);
    }
    const bare = await parseArtifactFile(JSON.stringify(artifact()));
    expect(bare.ok).toBe(true);
    if (bare.ok) expect(bare.warnings.length).toBeGreaterThan(0);
  });
});

describe("hostile import", () => {
  it("rejects secret fields at any depth, in any spelling", async () => {
    const text = await serializeArtifactFile(artifact(), AT);
    for (const field of ["apiKey", "api_key", "Authorization", "client-secret", "accessToken"]) {
      const poisoned = recordOf(JSON.parse(text));
      const inner = recordOf(poisoned["artifact"]);
      inner[field] = "sk-should-never-import";
      const result = await parseArtifactFile(JSON.stringify(poisoned));
      expect(result).toEqual(expect.objectContaining({ ok: false, reason: "forbidden-field" }));
    }
    const nested = recordOf(JSON.parse(text));
    const diagram = blocksOf(nested)[1];
    if (diagram === undefined) throw new Error("fixture diagram missing");
    diagram["scene"] = { ...recordOf(diagram["scene"]), password: "hunter2" };
    expect(await parseArtifactFile(JSON.stringify(nested))).toEqual(
      expect.objectContaining({ ok: false, reason: "forbidden-field" }),
    );
  });

  it("drops unknown fields with a warning instead of rejecting", async () => {
    const text = await serializeArtifactFile(artifact(), AT);
    const withExtras = recordOf(JSON.parse(text));
    withExtras["futureEnvelopeField"] = 1;
    const inner = recordOf(withExtras["artifact"]);
    inner["futureArtifactField"] = { nested: true };
    const blocks = blocksOf(withExtras);
    const first = blocks[0];
    if (first !== undefined) first["futureBlockField"] = "x";
    const result = await parseArtifactFile(JSON.stringify(withExtras));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.warnings.some((warning) => warning.includes("dropped unknown"))).toBe(true);
      expect(result.artifact).toEqual(artifact());
    }
  });

  it("rejects oversize, non-JSON, wrong format and future versions", async () => {
    expect(await parseArtifactFile("x".repeat(4_000_001))).toEqual(
      expect.objectContaining({ ok: false, reason: "too-large" }),
    );
    expect(await parseArtifactFile("not json")).toEqual(
      expect.objectContaining({ ok: false, reason: "invalid-json" }),
    );
    expect(await parseArtifactFile(JSON.stringify({ format: "other", artifact: {} }))).toEqual(
      expect.objectContaining({ ok: false, reason: "bad-format" }),
    );
    const future = JSON.stringify({
      format: "manimize-artifact",
      schemaVersion: 99,
      artifact: artifact(),
    });
    expect(await parseArtifactFile(future)).toEqual(
      expect.objectContaining({ ok: false, reason: "unsupported-version" }),
    );
    const invalid = JSON.stringify({
      format: "manimize-artifact",
      schemaVersion: 1,
      artifact: { ...artifact(), blocks: [] },
    });
    expect(await parseArtifactFile(invalid)).toEqual(
      expect.objectContaining({ ok: false, reason: "invalid-artifact" }),
    );
  });
});
