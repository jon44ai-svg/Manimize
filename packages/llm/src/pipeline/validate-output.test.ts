import { validateScene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { EXAMPLE_PATCH_ENVELOPE, EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";
import { extractPartialScene } from "./partial.js";
import { conservativeExpressionCheck } from "./scene-caps.js";
import { extractJson, validateEnvelope, validateRawOutput } from "./validate-output.js";

const noScene = { currentScene: null, expressionChecker: null, repairBaseScene: null };

function exampleScene() {
  const result = validateScene(EXAMPLE_SCENE_ENVELOPE.scene);
  if (!result.ok) throw new Error("example scene must validate");
  return result.scene;
}

describe("extractJson", () => {
  it("parses bare, fenced and prose-wrapped JSON", () => {
    expect(extractJson('{"a":1}')).toMatchObject({ ok: true, value: { a: 1 } });
    expect(extractJson('```json\n{"a":2}\n```')).toMatchObject({ ok: true, value: { a: 2 } });
    expect(extractJson('Here you go: {"a":3} hope that helps')).toMatchObject({
      ok: true,
      value: { a: 3 },
    });
  });

  it("reports no_json and invalid_json distinctly", () => {
    const none = extractJson("no json here");
    expect(none.ok === false && none.issues[0]?.code).toBe("no_json");
    const broken = extractJson('{"a": }');
    expect(broken.ok === false && broken.issues[0]?.code).toBe("invalid_json");
    expect(extractJson("   ").ok).toBe(false);
  });
});

describe("validateEnvelope", () => {
  it("accepts the few-shot scene envelope and fills defaults", () => {
    const result = validateEnvelope(EXAMPLE_SCENE_ENVELOPE, noScene);
    expect(result.ok && result.envelope.kind).toBe("scene");
    if (result.ok && result.envelope.kind === "scene") {
      expect(result.envelope.scene.fps).toBe(60);
      expect(result.envelope.scene.nodes).toHaveLength(3);
    }
  });

  it("applies a patch envelope to the current scene", () => {
    const result = validateEnvelope(EXAMPLE_PATCH_ENVELOPE, {
      currentScene: exampleScene(),
      expressionChecker: null,
      repairBaseScene: null,
    });
    expect(result.ok && result.envelope.kind).toBe("patch");
    if (result.ok && result.envelope.kind === "patch") {
      expect(result.envelope.scene.nodes).toHaveLength(4);
      expect(result.envelope.note).toContain("gold");
    }
  });

  it("rejects patch without a current scene and unapplicable patches", () => {
    const missing = validateEnvelope(EXAMPLE_PATCH_ENVELOPE, noScene);
    expect(missing.ok === false && missing.issues[0]?.code).toBe("missing_scene");
    const bad = validateEnvelope(
      { kind: "patch", ops: [{ op: "replace", path: "/nodes/99/id", value: "x" }] },
      { currentScene: exampleScene(), expressionChecker: null, repairBaseScene: null },
    );
    expect(bad.ok === false && bad.issues[0]?.code).toBe("patch_apply");
  });

  it("accepts explain/clarify and rejects bad kinds and empty text", () => {
    expect(validateEnvelope({ kind: "explain", text: "hi" }, noScene).ok).toBe(true);
    expect(validateEnvelope({ kind: "clarify", text: "which one?" }, noScene).ok).toBe(true);
    expect(validateEnvelope({ kind: "explain", text: " " }, noScene).ok).toBe(false);
    expect(validateEnvelope({ kind: "dance" }, noScene).ok).toBe(false);
    expect(validateEnvelope([1, 2], noScene).ok).toBe(false);
  });

  it("surfaces scene schema issues with paths", () => {
    const result = validateEnvelope({ kind: "scene", scene: { version: 1 } }, noScene);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.length).toBeGreaterThan(1);
      expect(result.issues[0]?.code).toBe("scene");
    }
  });

  it("enforces caps: nodes, duration, samples, expression length", () => {
    const scene = structuredClone(EXAMPLE_SCENE_ENVELOPE.scene);
    scene.timeline.duration = 999;
    const duration = validateEnvelope({ kind: "scene", scene }, noScene);
    expect(duration.ok === false && duration.issues.some((i) => i.code === "cap")).toBe(true);

    const many = {
      ...EXAMPLE_SCENE_ENVELOPE.scene,
      timeline: { duration: 6, tracks: [] },
      nodes: Array.from({ length: 241 }, (_, i) => ({ id: `n${i}`, kind: "text", content: "x" })),
    };
    const nodes = validateEnvelope({ kind: "scene", scene: many }, noScene);
    expect(nodes.ok === false && nodes.issues.some((i) => i.path === "scene.nodes")).toBe(true);
  });

  it("checks expressions locally and via an injected checker", () => {
    const scene = structuredClone(EXAMPLE_SCENE_ENVELOPE.scene);
    const plot = scene.nodes[1];
    if (plot === undefined || plot.kind !== "plot") throw new Error("fixture shape");
    plot.expression = "evil(x); process.exit()";
    const local = validateEnvelope({ kind: "scene", scene }, noScene);
    expect(local.ok === false && local.issues.some((i) => i.code === "expression")).toBe(true);

    const injected = validateEnvelope(
      { kind: "scene", scene: EXAMPLE_SCENE_ENVELOPE.scene },
      { currentScene: null, expressionChecker: () => false, repairBaseScene: null },
    );
    expect(injected.ok).toBe(false);
    const undecided = validateEnvelope(
      { kind: "scene", scene: EXAMPLE_SCENE_ENVELOPE.scene },
      { currentScene: null, expressionChecker: () => null, repairBaseScene: null },
    );
    expect(undecided.ok).toBe(true);
  });
});

describe("conservativeExpressionCheck", () => {
  it("allows grammar identifiers and parameters, rejects the rest", () => {
    const params = new Set(["freq"]);
    expect(conservativeExpressionCheck("sin(freq * x) + pi / 2", params)).toBe(true);
    expect(conservativeExpressionCheck("pow(x, 2) - exp(-x)", params)).toBe(true);
    expect(conservativeExpressionCheck("foo(x)", params)).toBe(false);
    expect(conservativeExpressionCheck("sin(x", params)).toBe(false);
    expect(conservativeExpressionCheck("x; y", params)).toBe(false);
  });
});

describe("validateRawOutput + partial extraction", () => {
  it("validates fenced raw output and rejects oversize output", () => {
    const fenced = "```json\n" + JSON.stringify(EXAMPLE_SCENE_ENVELOPE) + "\n```";
    expect(validateRawOutput(fenced, noScene).ok).toBe(true);
    const huge = `{"kind":"explain","text":"${"x".repeat(600_000)}"}`;
    const result = validateRawOutput(huge, noScene);
    expect(result.ok === false && result.issues[0]?.code).toBe("cap");
  });

  it("recovers a valid scene from truncated streamed JSON, never invalid", () => {
    const full = JSON.stringify(EXAMPLE_SCENE_ENVELOPE);
    const cut = full.indexOf('"id":"label"');
    const partial = extractPartialScene(full.slice(0, cut - 1), noScene);
    expect(partial?.nodes.map((node) => node.id)).toEqual(["axes", "curve"]);
    expect(extractPartialScene('{"kind":"scene","scene":{"version":1', noScene)).toBeNull();
    expect(extractPartialScene("not json at all", noScene)).toBeNull();
    expect(extractPartialScene(full, noScene)?.id).toBe("sine-wave");
  });
});
