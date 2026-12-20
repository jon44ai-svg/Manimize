import { describe, expect, it } from "vitest";
import { providerWith } from "./providers/test-support.js";
import { createReliabilityStore, type ReliabilityStorageAdapter } from "./reliability.js";

/** Per-model learned reliability: recording, warning, persistence. */

const provider = providerWith({
  id: "openrouter",
  baseUrl: "https://openrouter.ai/api/v1",
  model: "deepseek/deepseek-v4.1-flash",
});

function memoryAdapter(): ReliabilityStorageAdapter & { value: string | null } {
  const box: { value: string | null } = { value: null };
  return {
    get value() {
      return box.value;
    },
    read: () => box.value,
    write: (value) => {
      box.value = value;
    },
  };
}

describe("reliability store", () => {
  it("warns after repeated structured failures, clears on success streak", () => {
    const store = createReliabilityStore(null);
    expect(store.warning(provider, provider.model)).toBeNull();
    store.record({ provider, outcome: "invalid-output" });
    store.record({ provider, outcome: "budget-stop" });
    expect(store.warning(provider, provider.model)).toBeNull();
    store.record({ provider, outcome: "length" });
    const warning = store.warning(provider, provider.model);
    expect(warning?.level).toBe("warn");
    expect(warning?.failures).toBe(3);
    expect(warning?.failureRate).toBe(1);
    expect(warning?.message).toContain("stronger model");
    store.record({ provider, outcome: "success" });
    store.record({ provider, outcome: "success" });
    store.record({ provider, outcome: "success" });
    store.record({ provider, outcome: "success" });
    // 3 failures / 7 samples is below the rate threshold and streak reset.
    expect(store.warning(provider, provider.model)).toBeNull();
  });

  it("persists through the adapter and reloads", () => {
    const adapter = memoryAdapter();
    const first = createReliabilityStore(adapter);
    first.record({ provider, outcome: "empty" });
    first.record({ provider, outcome: "success" });
    expect(adapter.value).toContain("deepseek-v4.1-flash");
    const second = createReliabilityStore(adapter);
    const record = second.lookup("openrouter", provider.model);
    expect(record?.successes).toBe(1);
    expect(record?.failures).toBe(1);
    expect(record?.lastOutcome).toBe("success");
  });

  it("corrupt stored data loads as empty, never throws", () => {
    const adapter: ReliabilityStorageAdapter = {
      read: () => "{not json",
      write: () => undefined,
    };
    const store = createReliabilityStore(adapter);
    expect(store.lookup(provider, provider.model)).toBeNull();
    store.record({ provider, outcome: "success" });
    expect(store.lookup(provider, provider.model)?.successes).toBe(1);
  });

  it("records are per provider+model", () => {
    const store = createReliabilityStore(null);
    store.record({ provider, outcome: "invalid-output" });
    const other = { ...provider, model: "meta/muse" };
    expect(store.lookup(other, other.model)).toBeNull();
    expect(store.lookup(provider, provider.model)?.failures).toBe(1);
  });
});
