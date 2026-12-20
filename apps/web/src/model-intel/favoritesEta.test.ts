import { describe, expect, it } from "vitest";
import { buildModelRows, sortModelRows } from "./catalog";
import { estimateTask } from "./eta";
import {
  isFavorite,
  loadFavorites,
  pinFavoritesFirst,
  saveFavorites,
  toggleFavorite,
} from "./favorites";
import { appendTurnStats, loadLocalStats, recordTurnStats, samplesFor } from "./localStats";
import { EMPTY_PRICING, type ModelRef, type StorageLike, type TurnStatsRecord } from "./types";

function memoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

const ref = (providerId: string, model: string): ModelRef => ({
  providerId,
  providerName: providerId,
  model,
});

describe("favorites", () => {
  it("stars, unstars, persists across providers", () => {
    const storage = memoryStorage();
    let favorites = toggleFavorite([], ref("openrouter", "a/b"));
    favorites = toggleFavorite(favorites, ref("groq", "c"));
    expect(isFavorite(favorites, ref("groq", "c"))).toBe(true);
    saveFavorites(favorites, storage);
    expect(loadFavorites(storage)).toEqual(favorites);
    favorites = toggleFavorite(favorites, ref("openrouter", "a/b"));
    expect(favorites).toEqual([ref("groq", "c")]);
  });

  it("pins favorites first in star order, rest stable", () => {
    const rows = [ref("p", "m1"), ref("p", "m2"), ref("p", "m3")];
    const pinned = pinFavoritesFirst(rows, [ref("p", "m3"), ref("p", "m1")], (row) => row);
    expect(pinned.map((row) => row.model)).toEqual(["m3", "m1", "m2"]);
  });

  it("garbage storage loads as empty", () => {
    const storage = memoryStorage();
    storage.setItem("manimize.modelIntel.favorites.v1", "{nope");
    expect(loadFavorites(storage)).toEqual([]);
  });
});

const turn = (patch: Partial<TurnStatsRecord>): TurnStatsRecord => ({
  providerId: "openrouter",
  model: "a/b",
  taskType: "scene",
  inputTokens: 8_000,
  outputTokens: 2_000,
  costUsd: 0.02,
  wallMs: 20_000,
  attempts: 1,
  success: true,
  at: "2026-12-20T00:00:00Z",
  ...patch,
});

describe("local stats + ETA", () => {
  it("recordTurnStats persists rolling samples", () => {
    const storage = memoryStorage();
    recordTurnStats(turn({}), storage);
    recordTurnStats(turn({ wallMs: 30_000 }), storage);
    const store = loadLocalStats(storage);
    expect(samplesFor(store, "openrouter", "a/b", "scene")).toHaveLength(2);
    expect(samplesFor(store, "openrouter", "a/b", "patch")).toHaveLength(0);
  });

  it("prior-only estimate uses seeded scene tokens and labels basis", () => {
    const pricing = { ...EMPTY_PRICING, input: 1, output: 2 };
    const estimate = estimateTask({ taskType: "scene", pricing, samples: [] });
    expect(estimate.basis).toBe("prior only");
    expect(estimate.inputTokens).toBe(8_000);
    // (8000*1 + 2500*2)/1e6 * 1.4 attempts
    expect(estimate.costUsdP50).toBeCloseTo(0.0182, 6);
    expect(estimate.etaSecondsP90).toBeGreaterThan(estimate.etaSecondsP50);
  });

  it("samples pull the estimate toward observed values (Bayesian blend)", () => {
    const pricing = { ...EMPTY_PRICING, input: 1, output: 2 };
    const slow = Array.from({ length: 8 }, () =>
      turn({ inputTokens: 16_000, wallMs: 80_000, attempts: 3 }),
    );
    const estimate = estimateTask({ taskType: "scene", pricing, samples: slow });
    expect(estimate.basis).toBe("prior + local samples");
    expect(estimate.inputTokens).toBeGreaterThan(8_000);
    expect(estimate.inputTokens).toBeLessThan(16_000);
    expect(estimate.etaSecondsP50).toBeGreaterThan(25);
    expect(estimate.sampleSize).toBe(8);
  });

  it("unreported pricing yields null cost, never zero", () => {
    const estimate = estimateTask({ taskType: "patch", pricing: EMPTY_PRICING, samples: [] });
    expect(estimate.costUsdP50).toBeNull();
  });
});

describe("catalog rows + sort", () => {
  it("unknown price/speed sorts last; favorites pin first", () => {
    const catalog = [
      {
        id: "cheap",
        name: "Cheap",
        contextLength: 1000,
        maxCompletionTokens: null,
        pricing: { ...EMPTY_PRICING, input: 0.1, output: 0.2 },
        supportedParameters: ["response_format"],
        structuredSupport: true,
      },
    ];
    const rows = buildModelRows({
      providerId: "openrouter",
      providerName: "OpenRouter",
      modelIds: ["mystery", "cheap"],
      catalog,
      favorites: [ref("openrouter", "mystery")],
      localStats: appendTurnStats({}, turn({ model: "cheap" })),
    });
    expect(sortModelRows(rows, "price", []).map((r) => r.ref.model)).toEqual(["cheap", "mystery"]);
    expect(
      sortModelRows(rows, "price", [ref("openrouter", "mystery")]).map((r) => r.ref.model),
    ).toEqual(["mystery", "cheap"]);
    expect(rows.find((r) => r.ref.model === "cheap")?.localThroughputTokPerSec).toBe(100);
  });
});
