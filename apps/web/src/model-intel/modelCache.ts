import { CATALOG_CACHE_STORAGE_KEY, MODEL_LIST_CACHE_STORAGE_KEY } from "./config";
import {
  defaultStorage,
  isRecord,
  numberOrNull,
  readJson,
  stringOrNull,
  writeJson,
  type CatalogModel,
  type PricingPerMillion,
  type StorageLike,
} from "./types";

/**
 * Persistent last-known model list + OpenRouter catalog (localStorage
 * sidecars, same pattern as favorites). A slow/dead network must never
 * block first use: startup renders the cache (labeled stale with its
 * timestamp) or the built-in shortlist, and a fetch only refreshes it.
 */

export interface CachedModelList {
  readonly models: readonly string[];
  readonly fetchedAt: number;
}

export interface CachedCatalog {
  readonly models: readonly CatalogModel[];
  readonly fetchedAt: number;
}

function cacheKey(providerId: string, baseUrl: string): string {
  return `${providerId}::${baseUrl}`;
}

function parseCachedList(raw: unknown): CachedModelList | null {
  if (!isRecord(raw) || !Array.isArray(raw["models"])) return null;
  const models = raw["models"].filter(
    (model): model is string => typeof model === "string" && model.length > 0,
  );
  const fetchedAt = numberOrNull(raw["fetchedAt"]);
  if (models.length === 0 || fetchedAt === null) return null;
  return { models, fetchedAt };
}

export function loadCachedModelList(
  providerId: string,
  baseUrl: string,
  storage: StorageLike | null = defaultStorage(),
): CachedModelList | null {
  const all = readJson(storage, MODEL_LIST_CACHE_STORAGE_KEY);
  if (!isRecord(all)) return null;
  return parseCachedList(all[cacheKey(providerId, baseUrl)]);
}

export function saveCachedModelList(
  providerId: string,
  baseUrl: string,
  models: readonly string[],
  fetchedAt: number,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (models.length === 0) return;
  const all = readJson(storage, MODEL_LIST_CACHE_STORAGE_KEY);
  const record: Record<string, unknown> = isRecord(all) ? { ...all } : {};
  record[cacheKey(providerId, baseUrl)] = { models, fetchedAt };
  writeJson(storage, MODEL_LIST_CACHE_STORAGE_KEY, record);
}

function parsePricing(raw: unknown): PricingPerMillion {
  const record = isRecord(raw) ? raw : {};
  return {
    input: numberOrNull(record["input"]),
    output: numberOrNull(record["output"]),
    cacheRead: numberOrNull(record["cacheRead"]),
    cacheWrite: numberOrNull(record["cacheWrite"]),
    reasoning: numberOrNull(record["reasoning"]),
  };
}

function parseCatalogModel(raw: unknown): CatalogModel | null {
  if (!isRecord(raw)) return null;
  const id = stringOrNull(raw["id"]);
  if (id === null) return null;
  const supported = raw["supportedParameters"];
  return {
    id,
    name: stringOrNull(raw["name"]) ?? id,
    contextLength: numberOrNull(raw["contextLength"]),
    maxCompletionTokens: numberOrNull(raw["maxCompletionTokens"]),
    pricing: parsePricing(raw["pricing"]),
    supportedParameters: Array.isArray(supported)
      ? supported.filter((item): item is string => typeof item === "string")
      : [],
    structuredSupport:
      typeof raw["structuredSupport"] === "boolean" ? raw["structuredSupport"] : null,
  };
}

export function loadCachedCatalog(
  storage: StorageLike | null = defaultStorage(),
): CachedCatalog | null {
  const raw = readJson(storage, CATALOG_CACHE_STORAGE_KEY);
  if (!isRecord(raw) || !Array.isArray(raw["models"])) return null;
  const fetchedAt = numberOrNull(raw["fetchedAt"]);
  if (fetchedAt === null) return null;
  const models = raw["models"]
    .map(parseCatalogModel)
    .filter((model): model is CatalogModel => model !== null);
  return models.length === 0 ? null : { models, fetchedAt };
}

export function saveCachedCatalog(
  models: readonly CatalogModel[],
  fetchedAt: number,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (models.length === 0) return;
  writeJson(storage, CATALOG_CACHE_STORAGE_KEY, { models, fetchedAt });
}

/** "cached list from 09:12 (stale — refresh when online)" style label. */
export function staleCacheLabel(kind: string, fetchedAt: number, now: number): string {
  const when = new Date(fetchedAt).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const ageMinutes = Math.max(0, Math.round((now - fetchedAt) / 60_000));
  const age =
    ageMinutes < 1
      ? "just now"
      : ageMinutes < 60
        ? `${ageMinutes}m ago`
        : `${Math.round(ageMinutes / 60)}h ago`;
  return `Showing cached ${kind} from ${when} (${age}, may be stale) — refresh when online.`;
}
