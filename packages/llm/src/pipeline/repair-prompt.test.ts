import { describe, expect, it } from "vitest";
import { issue } from "./envelope.js";
import { EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";
import { buildSystemPrompt } from "./prompt.js";
import { buildCompactRepair } from "./repair-prompt.js";
import { isObject, type JsonObject } from "./json-value.js";
import { validateEnvelope } from "./validate-output.js";

/** Compact repair: fragment + errors + id lists, patch-ops answer. */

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

function brokenSceneText(): string {
  const envelope = clonedEnvelope();
  const track = tracksOf(sceneOf(envelope))[0];
  if (track !== undefined) track["targetId"] = "mystery-node";
  return JSON.stringify(envelope);
}

const issues = [
  issue("scene", "scene.timeline.tracks[0].targetId", 'track "fade-in" targets unknown node'),
];

describe("buildCompactRepair", () => {
  it("sends fragment, errors and node ids — not catalog/examples/scene", () => {
    const repair = buildCompactRepair({
      issues,
      rawText: brokenSceneText(),
      prompt: "plot a sine wave",
      pythonEnabled: true,
    });
    const joined = repair.messages.map((message) => message.content).join("\n");
    expect(joined).toContain("failed validation");
    expect(joined).toContain("Declared node ids: axes (axes), curve (plot), label (tex)");
    expect(joined).toContain("timeline.tracks[0]");
    expect(joined).toContain("mystery-node");
    expect(joined).not.toContain("Template catalog");
    expect(joined).not.toContain("Example scene envelope");
    expect(joined).not.toContain("sin(freq * x)");
    expect(repair.repairBaseScene).not.toBeNull();
    const systemChars = buildSystemPrompt([], true).length;
    expect(joined.length).toBeLessThan(systemChars);
  });

  it("patch ops answer applies to the repair base scene and validates", () => {
    const repair = buildCompactRepair({
      issues,
      rawText: brokenSceneText(),
      prompt: "plot a sine wave",
      pythonEnabled: false,
    });
    const result = validateEnvelope(
      {
        kind: "patch",
        ops: [{ op: "replace", path: "/timeline/tracks/0/targetId", value: "curve" }],
        note: "retargeted",
      },
      { currentScene: null, expressionChecker: null, repairBaseScene: repair.repairBaseScene },
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.envelope.kind === "patch") {
      expect(result.envelope.scene.timeline.tracks[0]?.targetId).toBe("curve");
    }
  });

  it("unparseable output gets a full-envelope repair with capped raw text", () => {
    const repair = buildCompactRepair({
      issues: [issue("invalid_json", "$", "not valid JSON")],
      rawText: `{"kind":"scene",${"x".repeat(20_000)}`,
      prompt: "plot",
      pythonEnabled: false,
    });
    expect(repair.repairBaseScene).toBeNull();
    const joined = repair.messages.map((message) => message.content).join("\n");
    expect(joined).toContain("middle truncated");
    expect(joined.length).toBeLessThan(12_000);
  });
});

describe("wave-4 repair hints", () => {
  it("restates frozen tokens for kind/palette/narration issues only", () => {
    const repair = buildCompactRepair({
      issues: [
        issue("scene", "scene.nodes[1].kind", "unknown node kind"),
        issue("scene", "scene.palette", "invalid palette"),
        issue("artifact", "ops[0].narration", "narration over the cap"),
      ],
      rawText: "not json",
      prompt: "show a surface with narration",
      pythonEnabled: false,
    });
    const joined = repair.messages.map((message) => message.content).join("\n");
    expect(joined).toContain("surface3d");
    expect(joined).toContain("default|viridis|plasma|colorblind|mono");
    expect(joined).toContain("spoken script");
    const plain = buildCompactRepair({
      issues: [issue("scene", "scene.timeline.tracks[0].targetId", "unknown node")],
      rawText: "not json",
      prompt: "plot",
      pythonEnabled: false,
    });
    expect(plain.messages.map((m) => m.content).join("\n")).not.toContain("Hint:");
  });
});
