import { afterEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "@manimize/llm";
import { loadInitialSettings } from "./settingsHydration";
import { seedModelList } from "./useModelList";
import { OPENROUTER_SHORTLIST } from "../model-intel/config";
import { defaultCustomProvider } from "./config";

/**
 * Hydration transitions (2026-12-20 APK false states): the first
 * render must already show the configured provider/model/key state —
 * no OpenAI/no-model/No-key flash, no toggle banner.
 */

function stubStorage(entries: Readonly<Record<string, string>>): void {
  const store = new Map(Object.entries(entries));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  vi.stubGlobal("localStorage", localStorage);
  vi.stubGlobal("window", { localStorage });
}

const openRouterProvider = {
  ...defaultCustomProvider(),
  id: "openrouter",
  name: "OpenRouter",
  baseUrl: "https://openrouter.ai/api/v1",
  authStyle: "bearer" as const,
  requiresKey: true,
  model: "deepseek/deepseek-chat",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadInitialSettings", () => {
  it("configured OpenRouter is present synchronously, with rememberKey from storage", () => {
    stubStorage({
      [STORAGE_KEYS.providers]: JSON.stringify({
        providers: [openRouterProvider],
        selectedProviderId: "openrouter",
      }),
      [STORAGE_KEYS.rememberedKeys]: JSON.stringify({ openrouter: "sk-test" }),
      "manimize.disabledProviders.v1": JSON.stringify({ chat: ["openai"], decision: [] }),
    });
    const { settings, knownProviders } = loadInitialSettings(null);
    expect(settings.provider.id).toBe("openrouter");
    expect(settings.provider.model).toBe("deepseek/deepseek-chat");
    expect(settings.rememberKey).toBe(true);
    expect(settings.disabledProviderIds).toContain("openai");
    expect(settings.disabledProviderIds).not.toContain("openrouter");
    expect(knownProviders).toHaveLength(1);
  });

  it("empty storage falls back to defaults without throwing", () => {
    stubStorage({});
    const { settings } = loadInitialSettings(null);
    expect(settings.provider.id).toBe("openai");
    expect(settings.rememberKey).toBe(false);
  });

  it("corrupt storage falls back instead of bricking", () => {
    stubStorage({ [STORAGE_KEYS.providers]: "{broken" });
    expect(loadInitialSettings(null).settings.provider.id).toBe("openai");
  });
});

describe("seedModelList", () => {
  it("OpenRouter seeds the built-in shortlist when nothing is cached", () => {
    stubStorage({});
    const seed = seedModelList(openRouterProvider);
    expect(seed.source).toBe("built-in");
    expect(seed.models).toEqual(OPENROUTER_SHORTLIST);
  });

  it("other providers seed empty (manual entry / fetch)", () => {
    stubStorage({});
    const seed = seedModelList({ ...openRouterProvider, id: "openai" });
    expect(seed).toEqual({ models: [], source: "none", fetchedAt: null });
  });
});
