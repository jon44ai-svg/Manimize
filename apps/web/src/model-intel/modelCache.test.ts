import { describe, expect, it } from "vitest";
import { EMPTY_PRICING, type CatalogModel, type StorageLike } from "./types";
import {
  loadCachedCatalog,
  loadCachedModelList,
  saveCachedCatalog,
  saveCachedModelList,
  staleCacheLabel,
} from "./modelCache";

function memoryStorage(): StorageLike & { readonly store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

const catalogModel: CatalogModel = {
  id: "deepseek/deepseek-chat",
  name: "DeepSeek Chat",
  contextLength: 64000,
  maxCompletionTokens: null,
  pricing: { ...EMPTY_PRICING, input: 0.27, output: 1.1 },
  supportedParameters: ["response_format"],
  structuredSupport: true,
};

describe("model list cache", () => {
  it("round-trips per provider+baseUrl with timestamp", () => {
    const storage = memoryStorage();
    saveCachedModelList(
      "openrouter",
      "https://openrouter.ai/api/v1",
      ["a/b", "c/d"],
      1234,
      storage,
    );
    expect(loadCachedModelList("openrouter", "https://openrouter.ai/api/v1", storage)).toEqual({
      models: ["a/b", "c/d"],
      fetchedAt: 1234,
    });
    expect(loadCachedModelList("openai", "https://api.openai.com/v1", storage)).toBeNull();
  });

  it("corrupt or empty cache reads as null, never throws", () => {
    const storage = memoryStorage();
    storage.setItem("manimize.modelIntel.modelListCache.v1", "{nope");
    expect(loadCachedModelList("openrouter", "x", storage)).toBeNull();
    saveCachedModelList("openrouter", "x", [], 1, storage);
    expect(loadCachedModelList("openrouter", "x", storage)).toBeNull();
  });
});

describe("catalog cache", () => {
  it("round-trips catalog models with pricing", () => {
    const storage = memoryStorage();
    saveCachedCatalog([catalogModel], 5678, storage);
    expect(loadCachedCatalog(storage)).toEqual({ models: [catalogModel], fetchedAt: 5678 });
  });

  it("drops malformed entries, keeps valid ones", () => {
    const storage = memoryStorage();
    storage.setItem(
      "manimize.modelIntel.catalogCache.v1",
      JSON.stringify({ models: [{ nope: true }, catalogModel], fetchedAt: 9 }),
    );
    expect(loadCachedCatalog(storage)?.models).toEqual([catalogModel]);
  });
});

describe("staleCacheLabel", () => {
  it("names the cache, its age, and the refresh path", () => {
    const now = Date.parse("2026-12-20T12:00:00Z");
    const label = staleCacheLabel("model list", now - 30 * 60_000, now);
    expect(label).toContain("cached model list");
    expect(label).toContain("30m ago");
    expect(label).toContain("stale");
  });
});
