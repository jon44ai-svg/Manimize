import { describe, expect, it } from "vitest";
import { narrationCues, narrationScriptText, narrationSrt } from "./narrationScript";
import type { NarrationArtifactInput } from "./narrationScript";

const ARTIFACT: NarrationArtifactInput = {
  title: "Waves",
  blocks: [
    {
      kind: "text",
      id: "intro",
      markdown: "**ignored**",
      narration: "one two three four five six",
    },
    { kind: "diagram", id: "sine", title: "Sine wave" },
    { kind: "text", id: "end", markdown: "seven eight nine" },
  ],
};

describe("narration script + srt", () => {
  it("cues: narration wins, diagram dwells, timings from wpm + gap", () => {
    const cues = narrationCues(ARTIFACT, {
      wordsPerMinute: 60,
      diagramDwellSeconds: 4,
      cueGapSeconds: 0.5,
    });
    expect(cues.map((cue) => [cue.blockId, cue.startSeconds, cue.endSeconds])).toEqual([
      ["intro", 0, 6],
      ["sine", 6.5, 10.5],
      ["end", 11, 14],
    ]);
    expect(cues[1]?.text).toBe("[Diagram: Sine wave]");
  });

  it("script text and srt shape", () => {
    const script = narrationScriptText(ARTIFACT);
    expect(script).toContain("# Waves — narration script");
    expect(script).toContain("one two three four five six");
    expect(script).toContain("[Diagram: Sine wave]");
    const srt = narrationSrt(ARTIFACT, {
      wordsPerMinute: 60,
      diagramDwellSeconds: 4,
      cueGapSeconds: 0.5,
    });
    expect(srt).toContain("1\n00:00:00,000 --> 00:00:06,000\none two three four five six");
    expect(srt).toContain("2\n00:00:06,500 --> 00:00:10,500\n[Diagram: Sine wave]");
    expect(narrationSrt({ title: "x", blocks: [] })).toBe("");
  });
});
