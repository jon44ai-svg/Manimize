import { OPENROUTER_HOST, OPENROUTER_PROVIDER_ID, ROUTING_STORAGE_KEY } from "./config";
import {
  defaultStorage,
  isRecord,
  numberOrNull,
  readJson,
  writeJson,
  type StorageLike,
} from "./types";

/**
 * OpenRouter provider routing (docs/PROVIDERS.md "OpenRouter routing"):
 * the request body's `provider` object. `balanced` sends no `sort`, so
 * OpenRouter's default routing (effective price + throughput + latency +
 * reliability) applies; the other strategies map to documented sorts.
 */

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
  /** Pinned upstream provider slugs, tried in this order. */
  readonly pinnedProviders: readonly string[];
  readonly allowFallbacks: boolean;
  /** USD per 1M tokens caps; null = no cap on that side. */
  readonly maxPromptPricePerMillion: number | null;
  readonly maxCompletionPricePerMillion: number | null;
}

export const DEFAULT_ROUTING_SETTINGS: OpenRouterRoutingSettings = {
  strategy: "balanced",
  pinnedProviders: [],
  allowFallbacks: true,
  maxPromptPricePerMillion: null,
  maxCompletionPricePerMillion: null,
};

/** The wire shape merged into a chat-completions / responses body. */
export interface OpenRouterProviderPayload {
  readonly order?: readonly string[];
  readonly allow_fallbacks?: boolean;
  readonly sort?: string;
  readonly max_price?: {
    readonly prompt?: number;
    readonly completion?: number;
  };
}

/**
 * Pure payload builder. Returns null when settings equal the defaults
 * (nothing to send — OpenRouter default routing). When pinned providers
 * exist, `order` outranks `sort` upstream, so sort is omitted to avoid
 * implying both apply. `allow_fallbacks` is sent only when false (the
 * documented default is true), except a pin with fallbacks off must
 * still say so explicitly.
 */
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
  const payload: OpenRouterProviderPayload = {
    ...(pinned.length > 0 ? { order: pinned } : {}),
    ...(settings.allowFallbacks ? {} : { allow_fallbacks: false }),
    ...(sort !== null ? { sort } : {}),
    ...(Object.keys(maxPrice).length > 0 ? { max_price: maxPrice } : {}),
  };
  return Object.keys(payload).length === 0 ? null : payload;
}

/** True for the OpenRouter preset or any base URL on openrouter.ai. */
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
  const pinnedRaw = raw["pinnedProviders"];
  return {
    strategy: parseStrategy(raw["strategy"]),
    pinnedProviders: Array.isArray(pinnedRaw)
      ? [...new Set(pinnedRaw.filter((slug): slug is string => typeof slug === "string"))]
      : [],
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
