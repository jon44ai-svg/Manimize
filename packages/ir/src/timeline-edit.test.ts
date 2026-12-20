import { describe, expect, it } from "vitest";
import { sceneToFrame } from "./adapter.js";
import { hashScene, stableStringify } from "./hash.js";
import { parseScene, validateScene } from "./validate.js";
import {
  effectiveDurationSeconds,
  timelineTempo,
  trackTiming,
  withSceneDuration,
  withTempo,
  withTrackTiming,
} from "./timeline-edit.js";
import type { Scene } from "./schema.js";

const LEGACY_INPUT = {
  version: 1,
  id: "legacy",
  title: "Legacy",
  size: { width: 960, height: 540 },
  timeline: {
    duration: 4,
    tracks: [
      {
        id: "fade",
        targetId: "bob",
        property: "opacity",
        keyframes: [
          { time: 0, value: 0 },
          { time: 2, value: 1, easing: "linear" },
        ],
      },
    ],
  },
  nodes: [{ kind: "circle", id: "bob", radius: 1 }],
};
// Hash of LEGACY_INPUT parsed by the pre-tempo schema (base 7f4688d).
const LEGACY_HASH = "b1b20ffdd258eaa5d72d0e9638523f1a3ac2082302a1777c69fb00e08fd9cae4";

const legacy = (): Scene => parseScene(structuredClone(LEGACY_INPUT));

describe("tempo backward compatibility", () => {
  it("parses pre-tempo scenes unchanged: no tempo key, identical hash", async () => {
    const scene = legacy();
    expect("tempo" in scene.timeline).toBe(false);
    expect(stableStringify(scene)).not.toContain("tempo");
    expect(await hashScene(scene)).toBe(LEGACY_HASH);
    expect(timelineTempo(scene.timeline)).toBe(1);
    expect(effectiveDurationSeconds(scene)).toBe(4);
  });

  it("round-trips tempo through JSON and back to the legacy hash at 1", async () => {
    const slowed = withTempo(legacy(), 0.5);
    expect(slowed.timeline.tempo).toBe(0.5);
    expect(effectiveDurationSeconds(slowed)).toBe(8);
    const reparsed = parseScene(JSON.parse(JSON.stringify(slowed)));
    expect(reparsed.timeline.tempo).toBe(0.5);
    expect(await hashScene(reparsed)).toBe(await hashScene(slowed));
    const restored = withTempo(slowed, 1);
    expect("tempo" in restored.timeline).toBe(false);
    expect(await hashScene(restored)).toBe(LEGACY_HASH);
  });

  it("clamps tempo edits and rejects out-of-range tempo in scenes", () => {
    expect(withTempo(legacy(), 99).timeline.tempo).toBe(2);
    expect(withTempo(legacy(), 0).timeline.tempo).toBe(0.25);
    const bad = structuredClone(LEGACY_INPUT);
    Object.assign(bad.timeline, { tempo: 3 });
    expect(validateScene(bad).ok).toBe(false);
  });
});

describe("adapter timing at tempo", () => {
  it("samples scene time = playback * tempo and reports playback duration", () => {
    const fast = withTempo(legacy(), 2);
    const atPlayback1 = sceneToFrame(fast, {}, 1);
    const atScene2 = sceneToFrame(legacy(), {}, 2);
    expect(atPlayback1.nodes).toEqual(atScene2.nodes);
    expect(atPlayback1.timeline.duration).toBe(2);
    const slow = withTempo(legacy(), 0.5);
    expect(sceneToFrame(slow, {}, 2).nodes).toEqual(sceneToFrame(legacy(), {}, 1).nodes);
    expect(sceneToFrame(slow).timeline.duration).toBe(8);
  });
});

describe("track timing derivation and edits", () => {
  it("derives delay/duration/easing from keyframes", () => {
    const track = legacy().timeline.tracks[0];
    if (track === undefined) throw new Error("fixture track missing");
    expect(trackTiming(track)).toEqual({ delaySeconds: 0, durationSeconds: 2, easing: "linear" });
  });

  it("rewrites keyframe times for delay + duration, clamped to the scene", () => {
    const moved = withTrackTiming(legacy(), "fade", { delaySeconds: 1, durationSeconds: 1 });
    expect(moved.timeline.tracks[0]?.keyframes.map((kf) => kf.time)).toEqual([1, 2]);
    const clamped = withTrackTiming(legacy(), "fade", { delaySeconds: 99, durationSeconds: 99 });
    expect(clamped.timeline.tracks[0]?.keyframes.map((kf) => kf.time)).toEqual([0, 4]);
    expect(validateScene(clamped).ok).toBe(true);
    // Original scene untouched.
    expect(legacy().timeline.tracks[0]?.keyframes.map((kf) => kf.time)).toEqual([0, 2]);
  });

  it("applies easing override to every keyframe", () => {
    const eased = withTrackTiming(legacy(), "fade", { easing: "easeOut" });
    expect(eased.timeline.tracks[0]?.keyframes.map((kf) => kf.easing)).toEqual([
      "easeOut",
      "easeOut",
    ]);
  });

  it("scales keyframes proportionally on scene-duration edit", () => {
    const stretched = withSceneDuration(legacy(), 8);
    expect(stretched.timeline.duration).toBe(8);
    expect(stretched.timeline.tracks[0]?.keyframes.map((kf) => kf.time)).toEqual([0, 4]);
    expect(validateScene(stretched).ok).toBe(true);
    expect(withSceneDuration(legacy(), 0).timeline.duration).toBe(0.5);
  });
});
