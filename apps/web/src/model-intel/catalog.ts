import { pinFavoritesFirst } from "./favorites";
import { localSpeed, samplesForModel, type LocalStatsStore } from "./localStats";
import { EMPTY_PRICING, type CatalogModel, type ModelRef, type PricingPerMillion } from "./types";

/**
 * Browser/selector rows: fetched model ids merged with catalog pricing
 * (when the provider reports it), favorites, and locally measured speed.
 * Unknown price/speed sorts last — never treated as zero/free.
 */

export const MODEL_SORTS = ["favorites", "price", "speed", "name"] as const;
export type ModelSort = (typeof MODEL_SORTS)[number];

export const MODEL_SORT_LABELS: Readonly<Record<ModelSort, string>> = {
  favorites: "Favorites first",
  price: "Cheapest input",
  speed: "Fastest (local)",
  name: "Name",
};

export interface ModelRow {
  readonly ref: ModelRef;
  readonly catalog: CatalogModel | null;
  readonly pricing: PricingPerMillion;
  readonly favorite: boolean;
  readonly localThroughputTokPerSec: number | null;
  readonly localSampleSize: number;
}

export function buildModelRows(input: {
  readonly providerId: string;
  readonly providerName: string;
  readonly modelIds: readonly string[];
  readonly catalog: readonly CatalogModel[];
  readonly favorites: readonly ModelRef[];
  readonly localStats: LocalStatsStore;
}): readonly ModelRow[] {
  const catalogById = new Map(input.catalog.map((model) => [model.id, model]));
  const favoriteKeys = new Set(
    input.favorites.map((favorite) => `${favorite.providerId}::${favorite.model}`),
  );
  const ids = [...new Set([...input.modelIds, ...input.catalog.map((model) => model.id)])];
  return ids.map((model) => {
    const catalog = catalogById.get(model) ?? null;
    const speed = localSpeed(samplesForModel(input.localStats, input.providerId, model));
    return {
      ref: { providerId: input.providerId, providerName: input.providerName, model },
      catalog,
      pricing: catalog?.pricing ?? EMPTY_PRICING,
      favorite: favoriteKeys.has(`${input.providerId}::${model}`),
      localThroughputTokPerSec: speed.throughputTokPerSec,
      localSampleSize: speed.sampleSize,
    };
  });
}

function compareNullableAsc(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

export function sortModelRows(
  rows: readonly ModelRow[],
  sort: ModelSort,
  favorites: readonly ModelRef[],
): readonly ModelRow[] {
  if (sort === "favorites") return pinFavoritesFirst(rows, favorites, (row) => row.ref);
  const sorted = [...rows];
  if (sort === "price") {
    sorted.sort(
      (a, b) =>
        compareNullableAsc(a.pricing.input, b.pricing.input) ||
        compareNullableAsc(a.pricing.output, b.pricing.output),
    );
  } else if (sort === "speed") {
    sorted.sort((a, b) =>
      compareNullableAsc(b.localThroughputTokPerSec, a.localThroughputTokPerSec),
    );
  } else {
    sorted.sort((a, b) => a.ref.model.localeCompare(b.ref.model));
  }
  return pinFavoritesFirst(sorted, favorites, (row) => row.ref);
}

export function filterModelRows(
  rows: readonly ModelRow[],
  query: string,
  favoritesOnly: boolean,
): readonly ModelRow[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (favoritesOnly && !row.favorite) return false;
    if (needle.length === 0) return true;
    const name = row.catalog?.name ?? "";
    return row.ref.model.toLowerCase().includes(needle) || name.toLowerCase().includes(needle);
  });
}
