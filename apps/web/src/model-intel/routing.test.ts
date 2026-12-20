import { describe, expect, it } from "vitest";
import {
  buildOpenRouterRouting,
  isOpenRouterProvider,
  loadRoutingSettings,
  parseRoutingSettings,
  saveRoutingSettings,
  DEFAULT_ROUTING_SETTINGS,
  type OpenRouterRoutingSettings,
} from "./routing";
import type { StorageLike } from "./types";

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

const settings = (patch: Partial<OpenRouterRoutingSettings>): OpenRouterRoutingSettings => ({
  ...DEFAULT_ROUTING_SETTINGS,
  ...patch,
});

describe("buildOpenRouterRouting", () => {
  it("defaults send nothing (OpenRouter default routing)", () => {
    expect(buildOpenRouterRouting(DEFAULT_ROUTING_SETTINGS)).toBeNull();
  });

  it("maps strategies to documented sorts", () => {
    expect(buildOpenRouterRouting(settings({ strategy: "cheapest" }))).toEqual({ sort: "price" });
    expect(buildOpenRouterRouting(settings({ strategy: "fastest" }))).toEqual({
      sort: "latency",
    });
    expect(buildOpenRouterRouting(settings({ strategy: "highest-throughput" }))).toEqual({
      sort: "throughput",
    });
  });

  it("pins become order and outrank sort; fallbacks off is explicit", () => {
    expect(
      buildOpenRouterRouting(
        settings({
          strategy: "cheapest",
          pinnedProviders: ["deepinfra/turbo", "novita", "deepinfra/turbo"],
          allowFallbacks: false,
        }),
      ),
    ).toEqual({ order: ["deepinfra/turbo", "novita"], allow_fallbacks: false });
  });

  it("only/ignore/quantizations name inference providers explicitly", () => {
    expect(
      buildOpenRouterRouting(
        settings({
          onlyProviders: ["fireworks", "groq", "fireworks"],
          ignoreProviders: ["deepinfra"],
          quantizations: ["fp8", "bf16"],
        }),
      ),
    ).toEqual({
      only: ["fireworks", "groq"],
      ignore: ["deepinfra"],
      quantizations: ["fp8", "bf16"],
    });
  });

  it("max_price caps only the sides that are set", () => {
    expect(buildOpenRouterRouting(settings({ maxPromptPricePerMillion: 1 }))).toEqual({
      max_price: { prompt: 1 },
    });
    expect(
      buildOpenRouterRouting(
        settings({ maxPromptPricePerMillion: 1, maxCompletionPricePerMillion: 2 }),
      ),
    ).toEqual({ max_price: { prompt: 1, completion: 2 } });
  });
});

describe("routing settings persistence", () => {
  it("round-trips through storage and normalizes garbage", () => {
    const storage = memoryStorage();
    const value = settings({ strategy: "cheapest", pinnedProviders: ["a"], allowFallbacks: false });
    saveRoutingSettings(value, storage);
    expect(loadRoutingSettings(storage)).toEqual(value);
    expect(parseRoutingSettings("junk")).toEqual(DEFAULT_ROUTING_SETTINGS);
    expect(parseRoutingSettings({ strategy: "bogus", pinnedProviders: [1, "x", "x"] })).toEqual({
      ...DEFAULT_ROUTING_SETTINGS,
      pinnedProviders: ["x"],
    });
  });

  it("detects OpenRouter by preset id or host", () => {
    expect(isOpenRouterProvider({ id: "openrouter", baseUrl: "https://example.com" })).toBe(true);
    expect(isOpenRouterProvider({ id: "custom", baseUrl: "https://openrouter.ai/api/v1" })).toBe(
      true,
    );
    expect(isOpenRouterProvider({ id: "custom", baseUrl: "https://api.openai.com/v1" })).toBe(
      false,
    );
    expect(isOpenRouterProvider({ id: "custom", baseUrl: "not a url" })).toBe(false);
  });
});
