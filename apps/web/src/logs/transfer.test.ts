import { describe, expect, it } from "vitest";
import { createLogStore } from "./store";
import { exportLogsJsonText, lastTurnSummary, parseImportedLogs } from "./transfer";
import { createMemoryBackend } from "../storage/backends";

function seededStore() {
  const store = createLogStore({ backend: createMemoryBackend() });
  store.append({
    kind: "system",
    message: "app started",
    id: "e1",
    ts: "2026-12-20T00:00:00.000Z",
  });
  store.append({
    kind: "error",
    id: "e2",
    ts: "2026-12-20T00:01:00.000Z",
    outcome: "failed",
    attempts: 4,
    provider: "DeepSeek",
    model: "deepseek-v4.1-flash",
    structuredMode: "prompt-only",
    degradation: "strict-schema -> prompt-only",
    validationErrors: ["unknown track target"],
    autoFixes: ["stripped code fence"],
    usage: { inputTokens: 28_000, outputTokens: 900, reasoningTokens: null },
    costUsd: 0.0123,
    durationMs: 101_000,
    message: "repairs exhausted",
  });
  return store;
}

describe("export -> import round trip", () => {
  it("preserves entries exactly and carries a last-turn header", () => {
    const store = seededStore();
    const json = exportLogsJsonText(store.entries());
    const envelope = JSON.parse(json);
    expect(envelope.format).toBe("manimize.logs");
    expect(envelope.version).toBe(1);
    expect(envelope.lastTurn).toEqual({
      ts: "2026-12-20T00:01:00.000Z",
      kind: "error",
      outcome: "failed",
      provider: "DeepSeek",
      model: "deepseek-v4.1-flash",
      attempts: 4,
      durationMs: 101_000,
      costUsd: 0.0123,
      message: "repairs exhausted",
    });
    const imported = parseImportedLogs(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.entries).toEqual(store.entries());
      expect(imported.droppedCount).toBe(0);
      expect(imported.lastTurn).toEqual(envelope.lastTurn);
    }
  });

  it("exports an empty log with a null header and imports it back", () => {
    const imported = parseImportedLogs(exportLogsJsonText([]));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.entries).toEqual([]);
      expect(imported.lastTurn).toBeNull();
    }
    expect(lastTurnSummary([])).toBeNull();
  });
});
