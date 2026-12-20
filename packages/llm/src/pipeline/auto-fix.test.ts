import { describe, expect, it } from "vitest";
import { resolveIdAlias } from "./auto-fix-alias.js";
import { extractJson } from "./extract-json.js";
import { EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";
import { validateEnvelope, validateRawOutput } from "./validate-output.js";

/** Deterministic pre-repair: salvage, alias retarget, drop, defaults. */

const noScene = { currentScene: null, expressionChecker: null, repairBaseScene: null };

function sceneEnvelope(mutate: (scene: Record<string, unknown>) => void): unknown {
  const envelope = structuredClone(EXAMPLE_SCENE_ENVELOPE) as unknown as {
    kind: string;
    scene: Record<string, unknown>;
  };
  mutate(envelope.scene);
  return envelope;
}

function tracksOf(scene: Record<string, unknown>): Record<string, unknown>[] {
  const timeline = scene["timeline"] as Record<string, unknown>;
  return timeline["tracks"] as Record<string, unknown>[];
}

describe("extractJson salvage", () => {
  it("removes trailing commas and reports the fix", () => {
    const result = extractJson('{"kind":"explain","text":"hi",}');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.autoFixes.map((fix) => fix.kind)).toContain("trailing-commas");
    }
  });

  it("closes truncated JSON (finish=length cut-off)", () => {
    const result = extractJson('{"kind":"explain","text":"hello wor');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({ kind: "explain", text: "hello wor" });
      expect(result.autoFixes.map((fix) => fix.kind)).toContain("truncation-closed");
    }
  });

  it("salvages an unclosed fence and prose around the object", () => {
    const fenced = extractJson('```json\n{"kind":"explain","text":"hi"}');
    expect(fenced.ok).toBe(true);
    const prose = extractJson('Sure! {"kind":"explain","text":"hi"} hope that helps }');
    expect(prose.ok).toBe(true);
    if (prose.ok) expect(prose.autoFixes.map((fix) => fix.kind)).toContain("prose-trimmed");
  });

  it("escapes raw newlines inside strings", () => {
    const result = extractJson('{"kind":"explain","text":"line one\nline two"}');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.autoFixes.map((fix) => fix.kind)).toContain("control-chars-escaped");
    }
  });

  it("clean JSON reports no fixes", () => {
    const result = extractJson('{"kind":"explain","text":"hi"}');
    expect(result.ok && result.autoFixes).toEqual([]);
  });
});

describe("resolveIdAlias", () => {
  const nodes = ["axes", "curve", "label", "my-label"];
  it("matches case, separators and tex-/text- prefixes", () => {
    expect(resolveIdAlias("Label", nodes)).toBe("label");
    expect(resolveIdAlias("tex-label", nodes)).toBe("label");
    expect(resolveIdAlias("text_label", nodes)).toBe("label");
    expect(resolveIdAlias("my_label", nodes)).toBe("my-label");
    expect(resolveIdAlias("curve", nodes)).toBe("curve");
  });

  it("retargets by unique prefix, refuses ambiguity", () => {
    expect(resolveIdAlias("curv", nodes)).toBe("curve");
    expect(resolveIdAlias("label", ["tex-label", "text-label"])).toBeNull();
    expect(resolveIdAlias("ghost", nodes)).toBeNull();
  });
});

describe("scene auto-fix through validateEnvelope", () => {
  it("retargets a track targeting tex-<node> instead of failing", () => {
    const envelope = sceneEnvelope((scene) => {
      const track = tracksOf(scene)[0];
      if (track !== undefined) track["targetId"] = "tex-label";
    });
    const result = validateEnvelope(envelope, noScene);
    expect(result.ok).toBe(true);
    expect(result.autoFixes.map((fix) => fix.kind)).toContain("reference-retargeted");
    if (result.ok && result.envelope.kind === "scene") {
      expect(result.envelope.scene.timeline.tracks[0]?.targetId).toBe("label");
    }
  });

  it("drops a track targeting a truly unknown node, scene still renders", () => {
    const envelope = sceneEnvelope((scene) => {
      const track = tracksOf(scene)[0];
      if (track !== undefined) track["targetId"] = "ghost-node";
    });
    const result = validateEnvelope(envelope, noScene);
    expect(result.ok).toBe(true);
    expect(result.autoFixes.map((fix) => fix.kind)).toContain("track-dropped");
    if (result.ok && result.envelope.kind === "scene") {
      expect(result.envelope.scene.timeline.tracks).toHaveLength(0);
    }
  });

  it("fills required defaults and infers a missing envelope kind", () => {
    const result = validateEnvelope(
      { nodes: [{ id: "c", kind: "circle" }], timeline: { duration: 4, tracks: [] } },
      noScene,
    );
    expect(result.ok).toBe(true);
    expect(result.autoFixes.length).toBeGreaterThan(2);
    if (result.ok && result.envelope.kind === "scene") {
      expect(result.envelope.scene.title).toBe("Untitled scene");
      expect(result.envelope.scene.nodes[0]?.kind).toBe("circle");
    }
  });

  it("declares a missing parameter referenced by an expression", () => {
    const envelope = sceneEnvelope((scene) => {
      scene["parameters"] = [];
    });
    const result = validateEnvelope(envelope, noScene);
    expect(result.ok).toBe(true);
    expect(result.autoFixes.map((fix) => fix.kind)).toContain("parameter-declared");
    if (result.ok && result.envelope.kind === "scene") {
      expect(result.envelope.scene.parameters.map((p) => p.id)).toContain("freq");
    }
  });

  it("renames duplicate ids and fixes keyframes/easing", () => {
    const envelope = sceneEnvelope((scene) => {
      const nodes = scene["nodes"] as Record<string, unknown>[];
      nodes.push({ id: "curve", kind: "circle", radius: 1 });
      const track = tracksOf(scene)[0];
      if (track !== undefined) {
        track["keyframes"] = [
          { time: 99, value: 1, easing: "ease-in-out" },
          { time: 0, value: 0 },
        ];
      }
    });
    const result = validateEnvelope(envelope, noScene);
    expect(result.ok).toBe(true);
    const kinds = result.autoFixes.map((fix) => fix.kind);
    expect(kinds).toContain("duplicate-id-renamed");
    expect(kinds).toContain("keyframes-fixed");
    expect(kinds).toContain("easing-fixed");
  });

  it("raw output combines salvage fixes with scene fixes", () => {
    const text = `${JSON.stringify(EXAMPLE_SCENE_ENVELOPE).slice(0, -1)},}`;
    const result = validateRawOutput(text, noScene);
    expect(result.ok).toBe(true);
    expect(result.autoFixes.map((fix) => fix.kind)).toContain("trailing-commas");
  });
});
