import { OPENROUTER_HOST, OPENROUTER_PROVIDER_ID, ROUTING_STORAGE_KEY } from "./config";
import {
  defaultStorage,
  isRecord,
  numberOrNull,
  readJson,
  writeJson,
  type StorageLike,
} from "./types";

export const ROUTING_STRATEGIES = [
  "balanced",
  "cheapest",
  "fastest",
  "highest-throughput",
] as const;
export type RoutingStrategy = (typeof ROUTING_STRATEGIES)[number];

export const ROUTING_STRATEGY_LABELS: Readonly<Record<RoutingStrategy, string>> = {
  balanced: "Balanced (OpenRouter default)",
  cheapest: "Cheapest (sort: price)",
  fastest: "Fastest first token (sort: latency)",
  "highest-throughput": "Highest throughput (sort: throughput)",
};

const STRATEGY_SORT: Readonly<Record<RoutingStrategy, string | null>> = {
  balanced: null,
  cheapest: "price",
  fastest: "latency",
  "highest-throughput": "throughput",
};

export interface OpenRouterRoutingSettings {
  readonly strategy: RoutingStrategy;
  readonly pinnedProviders: readonly string[];
  readonly onlyProviders: readonly string[];
  readonly ignoreProviders: readonly string[];
  readonly quantizations: readonly string[];
  readonly allowFallbacks: boolean;
  readonly maxPromptPricePerMillion: number | null;
  readonly maxCompletionPricePerMillion: number | null;
}

export const DEFAULT_ROUTING_SETTINGS: OpenRouterRoutingSettings = {
  strategy: "balanced",
  pinnedProviders: [],
  onlyProviders: [],
  ignoreProviders: [],
  quantizations: [],
  allowFallbacks: true,
  maxPromptPricePerMillion: null,
  maxCompletionPricePerMillion: null,
};

export interface OpenRouterProviderPayload {
  readonly order?: readonly string[];
  readonly only?: readonly string[];
  readonly ignore?: readonly string[];
  readonly quantizations?: readonly string[];
  readonly allow_fallbacks?: boolean;
  readonly sort?: string;
  readonly max_price?: {
    readonly prompt?: number;
    readonly completion?: number;
  };
}

export function buildOpenRouterRouting(
  settings: OpenRouterRoutingSettings,
): OpenRouterProviderPayload | null {
  const pinned = [...new Set(settings.pinnedProviders.filter((slug) => slug.trim().length > 0))];
  const sort = pinned.length > 0 ? null : STRATEGY_SORT[settings.strategy];
  const maxPrice = {
    ...(settings.maxPromptPricePerMillion !== null
      ? { prompt: settings.maxPromptPricePerMillion }
      : {}),
    ...(settings.maxCompletionPricePerMillion !== null
      ? { completion: settings.maxCompletionPricePerMillion }
      : {}),
  };
  const clean = (slugs: readonly string[]): string[] => [
    ...new Set(slugs.filter((slug) => slug.trim().length > 0)),
  ];
  const only = clean(settings.onlyProviders);
  const ignore = clean(settings.ignoreProviders);
  const quantizations = clean(settings.quantizations);
  const payload: OpenRouterProviderPayload = {
    ...(pinned.length > 0 ? { order: pinned } : {}),
    ...(only.length > 0 ? { only } : {}),
    ...(ignore.length > 0 ? { ignore } : {}),
    ...(quantizations.length > 0 ? { quantizations } : {}),
    ...(settings.allowFallbacks ? {} : { allow_fallbacks: false }),
    ...(sort !== null ? { sort } : {}),
    ...(Object.keys(maxPrice).length > 0 ? { max_price: maxPrice } : {}),
  };
  return Object.keys(payload).length === 0 ? null : payload;
}

export function isOpenRouterProvider(provider: {
  readonly id: string;
  readonly baseUrl: string;
}): boolean {
  if (provider.id === OPENROUTER_PROVIDER_ID) return true;
  try {
    const host = new URL(provider.baseUrl).hostname;
    return host === OPENROUTER_HOST || host.endsWith(`.${OPENROUTER_HOST}`);
  } catch {
    return false;
  }
}

function parseStrategy(value: unknown): RoutingStrategy {
  return ROUTING_STRATEGIES.find((strategy) => strategy === value) ?? "balanced";
}

export function parseRoutingSettings(raw: unknown): OpenRouterRoutingSettings {
  if (!isRecord(raw)) return DEFAULT_ROUTING_SETTINGS;
  const slugList = (value: unknown): string[] =>
    Array.isArray(value)
      ? [...new Set(value.filter((slug): slug is string => typeof slug === "string"))]
      : [];
  return {
    strategy: parseStrategy(raw["strategy"]),
    pinnedProviders: slugList(raw["pinnedProviders"]),
    onlyProviders: slugList(raw["onlyProviders"]),
    ignoreProviders: slugList(raw["ignoreProviders"]),
    quantizations: slugList(raw["quantizations"]),
    allowFallbacks: raw["allowFallbacks"] !== false,
    maxPromptPricePerMillion: numberOrNull(raw["maxPromptPricePerMillion"]),
    maxCompletionPricePerMillion: numberOrNull(raw["maxCompletionPricePerMillion"]),
  };
}

export function loadRoutingSettings(
  storage: StorageLike | null = defaultStorage(),
): OpenRouterRoutingSettings {
  return parseRoutingSettings(readJson(storage, ROUTING_STORAGE_KEY));
}

export function saveRoutingSettings(
  settings: OpenRouterRoutingSettings,
  storage: StorageLike | null = defaultStorage(),
): void {
  writeJson(storage, ROUTING_STORAGE_KEY, settings);
}
