import { describe, expect, it } from "vitest";
import { narrationAvailable, saveNarrationFiles } from "./narrationExport";

describe("narration export", () => {
  it("reports unavailable honestly instead of saving empty files", async () => {
    const texts = { scriptText: null, srtText: null };
    expect(narrationAvailable(texts)).toBe(false);
    await expect(saveNarrationFiles("Pendulum", texts)).resolves.toEqual([
      { kind: "failed", detail: "Narration script unavailable for this scene." },
    ]);
  });

  it("is available when either file exists", () => {
    expect(narrationAvailable({ scriptText: "hi", srtText: null })).toBe(true);
    expect(narrationAvailable({ scriptText: null, srtText: "1\n" })).toBe(true);
  });
});
