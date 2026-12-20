import { describe, expect, it } from "vitest";
import { resolveIdAlias } from "./auto-fix-alias.js";
import { EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";
import { isObject, type JsonObject } from "./json-value.js";
import { validateEnvelope, validateRawOutput } from "./validate-output.js";

/** Deterministic pre-repair: salvage, alias retarget, drop, defaults. */

const noScene = { currentScene: null, expressionChecker: null, repairBaseScene: null };

function clonedEnvelope(): JsonObject {
  const parsed: unknown = JSON.parse(JSON.stringify(EXAMPLE_SCENE_ENVELOPE));
  if (!isObject(parsed) || !isObject(parsed["scene"])) throw new Error("fixture shape");
  return parsed;
}

function sceneOf(envelope: JsonObject): JsonObject {
  const scene = envelope["scene"];
  if (!isObject(scene)) throw new Error("fixture shape");
  return scene;
}

function tracksOf(scene: JsonObject): JsonObject[] {
  const timeline = scene["timeline"];
  if (!isObject(timeline) || !Array.isArray(timeline["tracks"])) throw new Error("fixture");
  return timeline["tracks"].filter(isObject);
}

function sceneEnvelope(mutate: (scene: JsonObject) => void): unknown {
  const envelope = clonedEnvelope();
  mutate(sceneOf(envelope));
  return envelope;
}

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
      const nodes = scene["nodes"];
      if (Array.isArray(nodes)) nodes.push({ id: "curve", kind: "circle", radius: 1 });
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
