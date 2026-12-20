import { describe, expect, it } from "vitest";
import { extractJson } from "./extract-json.js";

/** Deterministic JSON salvage before any LLM repair call. */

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
