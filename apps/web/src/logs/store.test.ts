import { describe, expect, it } from "vitest";
import { LOG_MESSAGE_MAX_CHARS } from "./config";
import { recordDecisionLog, recordTurnLog } from "./record";
import { createLogStore } from "./store";
import { createMemoryBackend } from "../storage/backends";

describe("log store", () => {
  it("appends with explicit nulls, generated id/ts, and persists", () => {
    const backend = createMemoryBackend();
    const store = createLogStore({ backend });
    const entry = store.append({ kind: "system", message: "started" });
    expect(entry.id.length).toBeGreaterThan(0);
    expect(Number.isNaN(Date.parse(entry.ts))).toBe(false);
    expect(entry.provider).toBeNull();
    expect(entry.validationErrors).toEqual([]);
    expect(entry.usage).toBeNull();
    const reloaded = createLogStore({ backend });
    expect(reloaded.entries()).toEqual([entry]);
  });

  it("evicts oldest entries past the count cap (ring buffer)", () => {
    const store = createLogStore({ backend: createMemoryBackend(), maxEntries: 3 });
    for (const message of ["a", "b", "c", "d", "e"]) store.append({ kind: "system", message });
    expect(store.entries().map((entry) => entry.message)).toEqual(["c", "d", "e"]);
  });

  it("evicts oldest entries past the serialized-size cap, keeping the newest", () => {
    const store = createLogStore({
      backend: createMemoryBackend(),
      maxEntries: 100,
      maxSerializedChars: 900,
    });
    for (let index = 0; index < 10; index += 1) {
      store.append({ kind: "error", message: `entry-${index}-${"x".repeat(200)}` });
    }
    const entries = store.entries();
    expect(entries.length).toBeLessThan(10);
    expect(entries[entries.length - 1]?.message).toContain("entry-9-");
    expect(JSON.stringify(entries).length).toBeLessThanOrEqual(900);
  });

  it("caps message length and notifies subscribers; clear empties storage", () => {
    const backend = createMemoryBackend();
    const store = createLogStore({ backend });
    let notifications = 0;
    const unsubscribe = store.subscribe(() => {
      notifications += 1;
    });
    const entry = store.append({ kind: "turn", message: "x".repeat(LOG_MESSAGE_MAX_CHARS + 500) });
    expect(entry.message.length).toBe(LOG_MESSAGE_MAX_CHARS);
    store.clear();
    expect(store.entries()).toEqual([]);
    expect(backend.getItem("manimize.logs.v1")).toBeNull();
    expect(notifications).toBe(2);
    unsubscribe();
    store.append({ kind: "system", message: "after" });
    expect(notifications).toBe(2);
  });

  it("survives corrupt persisted data", () => {
    const backend = createMemoryBackend();
    backend.setItem("manimize.logs.v1", "{not json");
    expect(createLogStore({ backend }).entries()).toEqual([]);
    backend.setItem("manimize.logs.v1", JSON.stringify([{ kind: "nope" }, 42, null]));
    expect(createLogStore({ backend }).entries()).toEqual([]);
  });
});

describe("recordTurnLog / recordDecisionLog (plain-object hooks)", () => {
  it("maps a TurnStatusView-like object, splitting the provider label", () => {
    const store = createLogStore({ backend: createMemoryBackend() });
    const entry = recordTurnLog(
      {
        outcome: "failed",
        attempts: 4,
        elapsedMs: 101_000,
        providerLabel: "DeepSeek · deepseek-v4.1-flash",
        detail: ["Issue: unknown track target"],
        error: "repairs exhausted",
        usage: { inputTokens: 28_000, outputTokens: null, reasoningTokens: null },
        costUsd: 0.0123,
        structuredMode: "prompt-only",
        degradation: "strict-schema -> prompt-only",
      },
      store,
    );
    expect(entry.kind).toBe("error");
    expect(entry.provider).toBe("DeepSeek");
    expect(entry.model).toBe("deepseek-v4.1-flash");
    expect(entry.durationMs).toBe(101_000);
    expect(entry.message).toBe("repairs exhausted");
    expect(entry.usage?.inputTokens).toBe(28_000);
  });

  it("records successful turns and decisions with their kinds", () => {
    const store = createLogStore({ backend: createMemoryBackend() });
    expect(recordTurnLog({ outcome: "scene", provider: "Mock", model: "mock-1" }, store).kind).toBe(
      "turn",
    );
    const decision = recordDecisionLog(
      { point: "template-ranking", source: "jev", summary: "picked sine", durationMs: 12 },
      store,
    );
    expect(decision.kind).toBe("decision");
    expect(decision.message).toBe("picked sine");
    expect(store.entries()).toHaveLength(2);
  });
});
