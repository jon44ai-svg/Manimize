import { describe, expect, it } from "vitest";
import { LOG_IMPORT_MAX_CHARS, LOG_IMPORT_MAX_ENTRIES } from "./config";
import { containsSecret } from "./redact";
import { parseImportedLogs } from "./transfer";

describe("hostile import", () => {
  it("rejects non-JSON, wrong format/version, and oversized text", () => {
    expect(parseImportedLogs("not json").ok).toBe(false);
    expect(parseImportedLogs(JSON.stringify({ format: "other", version: 1, entries: [] })).ok).toBe(
      false,
    );
    expect(
      parseImportedLogs(JSON.stringify({ format: "manimize.logs", version: 99, entries: [] })).ok,
    ).toBe(false);
    expect(parseImportedLogs("x".repeat(LOG_IMPORT_MAX_CHARS + 1)).ok).toBe(false);
    expect(parseImportedLogs(JSON.stringify({ format: "manimize.logs", version: 1 })).ok).toBe(
      false,
    );
  });

  it("strips forbidden/unknown keys, re-redacts secrets, drops invalid entries", () => {
    const hostile = JSON.stringify({
      format: "manimize.logs",
      version: 1,
      exportedAt: "2026-12-20T00:00:00.000Z",
      apiKey: "sk-smuggled1234567890",
      entries: [
        {
          kind: "error",
          id: "h1",
          ts: "2026-12-20T00:00:00.000Z",
          message: "boom sk-smuggled1234567890",
          apiKey: "sk-smuggled1234567890",
          __proto__: { polluted: true },
          constructor: { prototype: { polluted: true } },
          usage: { inputTokens: "lots", outputTokens: 5, evil: 1 },
          attempts: Number.NaN,
        },
        { kind: "not-a-kind", message: "drop me" },
        "just a string",
        null,
      ],
    });
    const imported = parseImportedLogs(hostile);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.entries).toHaveLength(1);
      expect(imported.droppedCount).toBe(3);
      const serialized = JSON.stringify(imported.entries);
      expect(serialized).not.toContain("sk-smuggled");
      expect(serialized).not.toContain("apiKey");
      expect(containsSecret(serialized)).toBe(false);
      expect(imported.entries[0]?.usage).toEqual({
        inputTokens: null,
        outputTokens: 5,
        reasoningTokens: null,
      });
    }
    expect(Object.prototype).not.toHaveProperty("polluted");
  });
});

describe("hostile import caps", () => {
  it("caps entry count, keeping the newest, and caps field sizes", () => {
    const entries = Array.from({ length: LOG_IMPORT_MAX_ENTRIES + 50 }, (_, index) => ({
      kind: "system",
      id: `id-${index}`,
      ts: "2026-12-20T00:00:00.000Z",
      message: index === LOG_IMPORT_MAX_ENTRIES + 49 ? "y".repeat(10_000) : `m${index}`,
      validationErrors:
        index === LOG_IMPORT_MAX_ENTRIES + 49
          ? Array.from({ length: 100 }, () => "v".repeat(1_000))
          : [],
    }));
    const imported = parseImportedLogs(
      JSON.stringify({ format: "manimize.logs", version: 1, entries }),
    );
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.entries).toHaveLength(LOG_IMPORT_MAX_ENTRIES);
      expect(imported.droppedCount).toBe(50);
      expect(imported.entries[0]?.id).toBe("id-50");
      const newest = imported.entries[imported.entries.length - 1];
      expect(newest?.message.length).toBeLessThanOrEqual(2_000);
      expect(newest?.validationErrors.length).toBeLessThanOrEqual(20);
    }
  });

  it("rejects an export whose entries are all invalid", () => {
    const result = parseImportedLogs(
      JSON.stringify({ format: "manimize.logs", version: 1, entries: [{ kind: "nope" }] }),
    );
    expect(result.ok).toBe(false);
  });
});
