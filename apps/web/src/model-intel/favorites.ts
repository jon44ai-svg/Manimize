import { FAVORITES_STORAGE_KEY } from "./config";
import {
  defaultStorage,
  isRecord,
  modelRefKey,
  readJson,
  stringOrNull,
  writeJson,
  type ModelRef,
  type StorageLike,
} from "./types";

/**
 * Favorite provider+model pairs, persisted in a localStorage sidecar
 * (independent of settings records, so no settings migration). Order is
 * star order; the selector pins favorites first in that order.
 */

function parseFavorites(raw: unknown): readonly ModelRef[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const favorites: ModelRef[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const providerId = stringOrNull(item["providerId"]);
    const model = stringOrNull(item["model"]);
    if (providerId === null || model === null) continue;
    const key = modelRefKey({ providerId, model });
    if (seen.has(key)) continue;
    seen.add(key);
    favorites.push({
      providerId,
      providerName: stringOrNull(item["providerName"]) ?? providerId,
      model,
    });
  }
  return favorites;
}

export function loadFavorites(storage: StorageLike | null = defaultStorage()): readonly ModelRef[] {
  return parseFavorites(readJson(storage, FAVORITES_STORAGE_KEY));
}

export function saveFavorites(
  favorites: readonly ModelRef[],
  storage: StorageLike | null = defaultStorage(),
): void {
  writeJson(storage, FAVORITES_STORAGE_KEY, favorites);
}

export function isFavorite(
  favorites: readonly ModelRef[],
  ref: Pick<ModelRef, "providerId" | "model">,
): boolean {
  const key = modelRefKey(ref);
  return favorites.some((favorite) => modelRefKey(favorite) === key);
}

/** Star when absent, unstar when present; returns the next list. */
export function toggleFavorite(favorites: readonly ModelRef[], ref: ModelRef): readonly ModelRef[] {
  if (isFavorite(favorites, ref)) {
    const key = modelRefKey(ref);
    return favorites.filter((favorite) => modelRefKey(favorite) !== key);
  }
  return [...favorites, ref];
}

/**
 * Pin favorites first (star order), keep the rest in their given order.
 * Rows are matched by providerId+model via the caller's key extractor.
 */
export function pinFavoritesFirst<Row>(
  rows: readonly Row[],
  favorites: readonly ModelRef[],
  rowRef: (row: Row) => Pick<ModelRef, "providerId" | "model">,
): readonly Row[] {
  const rank = new Map(favorites.map((favorite, index) => [modelRefKey(favorite), index]));
  return [...rows].sort((a, b) => {
    const rankA = rank.get(modelRefKey(rowRef(a)));
    const rankB = rank.get(modelRefKey(rowRef(b)));
    if (rankA === undefined && rankB === undefined) return 0;
    if (rankA === undefined) return 1;
    if (rankB === undefined) return -1;
    return rankA - rankB;
  });
}
