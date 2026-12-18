import { describe, expect, it } from "vitest";
import {
  SceneValidationError,
  hashScene,
  parseScene,
  stableStringify,
  validateScene,
  type SceneInput,
} from "./index.js";

const validScene: SceneInput = {
  version: 1,
  id: "pendulum",
  title: "Pendulum",
  seed: 42,
  size: { width: 1920, height: 1080 },
  parameters: [
    { id: "length", label: "Length", kind: "number", min: 0.5, max: 3, step: 0.1, default: 1.5 },
  ],
  timeline: {
    duration: 4,
    tracks: [
      {
        id: "fade",
        targetId: "bob",
        property: "opacity",
        keyframes: [
          { time: 0, value: 0 },
          { time: 1, value: 1, easing: "easeOut" },
        ],
      },
    ],
  },
  nodes: [
    { kind: "axes", id: "axes", xRange: [-4, 4], yRange: [-3, 3] },
    { kind: "circle", id: "bob", radius: { param: "length" } },
    { kind: "plot", id: "wave", expression: "sin(x)", domain: [-3.14, 3.14] },
  ],
};

describe("validateScene / parseScene", () => {
  it("accepts a valid scene and applies defaults", () => {
    const scene = parseScene(validScene);
    expect(scene.fps).toBe(60);
    expect(scene.background).toBe("#000000");
    expect(scene.nodes[1]?.visible).toBe(true);
    expect(scene.timeline.tracks[0]?.keyframes[0]?.easing).toBe("easeInOut");
  });

  it("rejects wrong version and unknown keys with schema issues", () => {
    const result = validateScene({ ...validScene, version: 2, bogus: true });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(SceneValidationError);
      expect(result.error.name).toBe("SceneValidationError");
      expect(result.error.issues.every((i) => i.code === "schema")).toBe(true);
    }
  });

  it("rejects duplicate ids across params, nodes and tracks", () => {
    const result = validateScene({
      ...validScene,
      nodes: [...(validScene.nodes ?? []), { kind: "text", id: "length", content: "hi" }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues.map((i) => i.code)).toContain("duplicate_id");
  });

  it("rejects undeclared param refs, unknown track targets and bad param ranges", () => {
    const result = validateScene({
      ...validScene,
      parameters: [{ id: "length", label: "Length", kind: "number", min: 3, max: 0.5, default: 1 }],
      timeline: {
        duration: 2,
        tracks: [
          {
            id: "t",
            targetId: "ghost",
            property: "opacity",
            keyframes: [{ time: 5, value: { param: "nope" } }],
          },
        ],
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const codes = result.error.issues.map((i) => i.code);
      expect(codes).toContain("param_range");
      expect(codes).toContain("unknown_target");
      expect(codes).toContain("unknown_param");
      expect(codes).toContain("keyframe_out_of_range");
    }
  });

  it("rejects unsorted keyframes", () => {
    const result = validateScene({
      ...validScene,
      timeline: {
        duration: 4,
        tracks: [
          {
            id: "fade",
            targetId: "bob",
            property: "opacity",
            keyframes: [
              { time: 2, value: 1 },
              { time: 1, value: 0 },
            ],
          },
        ],
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues.map((i) => i.code)).toContain("keyframe_order");
  });
});

describe("stableStringify / hashScene", () => {
  it("is key-order independent", () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: 3 } })).toBe(
      stableStringify({ a: { c: 3, d: 2 }, b: 1 }),
    );
  });

  it("rejects non-JSON values instead of dropping them", () => {
    expect(() => stableStringify({ a: undefined })).toThrow(TypeError);
    expect(() => stableStringify({ a: Number.NaN })).toThrow(TypeError);
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;
    expect(() => stableStringify(cyclic)).toThrow(TypeError);
  });

  it("hashes identical scenes identically and different scenes differently", async () => {
    const scene = parseScene(validScene);
    const [a, b] = await Promise.all([hashScene(scene), hashScene(parseScene(validScene))]);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
    const changed = parseScene({ ...validScene, seed: 43 });
    expect(await hashScene(changed)).not.toBe(a);
  });
});
