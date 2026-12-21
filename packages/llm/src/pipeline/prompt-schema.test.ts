import { validateScene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { GENERATION_LIMITS } from "../config.js";
import { buildSystemPrompt, buildUserTurn, type TemplateCatalogEntry } from "./prompt.js";
import { EXAMPLE_SCENE_ENVELOPE } from "./prompt-examples.js";
import { isObject } from "./json-value.js";
import { envelopeJsonSchema, patchOpsJsonSchema, sceneJsonSchema } from "./schema-json.js";

const catalog: readonly TemplateCatalogEntry[] = [
  {
    id: "function-plot",
    title: "Function plot",
    description: "Plot f(x) with sliders.",
    params: [{ key: "a", label: "Amplitude", min: 0, max: 3, default: 1 }],
    duration: 6,
  },
];

describe("buildSystemPrompt", () => {
  it("carries envelope contract, IR summary, catalog and few-shot", () => {
    const prompt = buildSystemPrompt(catalog, false);
    for (const needle of [
      '"kind":"scene"',
      '"kind":"patch"',
      '"kind":"explain"',
      '"kind":"clarify"',
      "function-plot",
      "a [0..3] default 1",
      "sin(freq * x)",
      String(GENERATION_LIMITS.maxNodes),
      "nodes LAST",
    ]) {
      expect(prompt).toContain(needle);
    }
  });

  it("few-shot scene example is a valid scene", () => {
    expect(validateScene(EXAMPLE_SCENE_ENVELOPE.scene).ok).toBe(true);
  });

  it("carries wave-4 3D, colour and narration guidance", () => {
    const prompt = buildSystemPrompt(catalog, false);
    for (const needle of [
      // Frozen 3D node kinds + scene fields (wave 4).
      "axes3d",
      "surface3d",
      "points3d",
      "line3d",
      "vector3d",
      "curve3d",
      "solid3d",
      "z = f(x,y)",
      "camera3d",
      "azimuthDeg",
      "colormap",
      '"sphere"|"box"|"cone"|"cylinder"',
      // When 3D vs 2D.
      "3D vs 2D",
      "inherently spatial",
      "Default to 2D",
      // Semantic colour + palette choice.
      "Colour is meaning",
      "same colour = same quantity",
      '"colorblind"',
      '"viridis"',
      '"plasma"',
      '"mono"',
      "red-vs-green",
      "contrast on the background",
      // Narration authoring.
      '"narration"',
      "spoken script",
      "three point one four",
      "40-90 words per block",
      "same language as the user",
      "Omit narration when not asked for",
    ]) {
      expect(prompt).toContain(needle);
    }
  });

  it("keeps the system prompt size disciplined", () => {
    // 9,692 chars at wave 4 (was 7,183 pre-wave-4, empty catalog):
    // guidance may grow the prompt, but not silently past this cap.
    expect(buildSystemPrompt([], false).length).toBeLessThan(10_000);
  });
});

describe("buildUserTurn", () => {
  it("includes prompt, intent, hint, scene and sliders when present", () => {
    const scene = validateScene(EXAMPLE_SCENE_ENVELOPE.scene);
    if (!scene.ok) throw new Error("fixture");
    const turn = buildUserTurn({
      prompt: "make it gold",
      currentScene: scene.scene,
      sliderValues: { freq: 2 },
      templateHint: "function-plot",
      intent: "patch",
    });
    expect(turn).toContain("make it gold");
    expect(turn).toContain('"patch"');
    expect(turn).toContain("function-plot");
    expect(turn).toContain("sine-wave");
    expect(turn).toContain('"freq":2');
  });

  it("omits absent context", () => {
    const turn = buildUserTurn({
      prompt: "plot x squared",
      currentScene: null,
      sliderValues: null,
      templateHint: null,
      intent: null,
    });
    expect(turn).toBe("plot x squared");
  });
});

describe("JSON schemas", () => {
  it("envelope schema covers all envelope kinds", () => {
    const variants = envelopeJsonSchema["oneOf"];
    if (!Array.isArray(variants)) throw new Error("oneOf expected");
    const kinds = variants.map((variant) => {
      if (!isObject(variant) || !isObject(variant["properties"])) throw new Error("shape");
      const kind = variant["properties"]["kind"];
      if (!isObject(kind)) throw new Error("shape");
      return kind["const"];
    });
    expect(kinds).toEqual(["scene", "patch", "artifact", "artifact-patch", "explain", "clarify"]);
  });

  it("scene schema mirrors ir fields and generation caps", () => {
    expect(sceneJsonSchema["required"]).toEqual(["version", "id", "title", "size", "timeline"]);
    const properties = sceneJsonSchema["properties"];
    if (!isObject(properties)) throw new Error("shape");
    const nodes = properties["nodes"];
    const parameters = properties["parameters"];
    expect(isObject(nodes) && nodes["maxItems"]).toBe(GENERATION_LIMITS.maxNodes);
    expect(isObject(parameters) && parameters["maxItems"]).toBe(GENERATION_LIMITS.maxParameters);
    expect(patchOpsJsonSchema["minItems"]).toBe(1);
  });
});
