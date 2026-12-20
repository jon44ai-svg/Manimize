import { TOKENS_PER_MILLION } from "./config";
import {
  EMPTY_PRICING,
  isRecord,
  numberOrNull,
  stringOrNull,
  type CatalogModel,
  type Percentiles,
  type PricingPerMillion,
  type UpstreamEndpoint,
} from "./types";

/**
 * OpenRouter catalog + endpoints parsing (docs/PROVIDERS.md citations).
 * Pricing arrives as USD-per-token strings; converted to per-1M here.
 * Anything unreported stays null — the UI says "stats unavailable"
 * instead of inventing numbers.
 */

const STRUCTURED_PARAMETERS: readonly string[] = ["response_format", "structured_outputs"];

function perMillion(value: unknown): number | null {
  const parsed =
    typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0
    ? Math.round(parsed * TOKENS_PER_MILLION * 1e6) / 1e6
    : null;
}

function parsePricing(raw: unknown): PricingPerMillion {
  if (!isRecord(raw)) return EMPTY_PRICING;
  return {
    input: perMillion(raw["prompt"]),
    output: perMillion(raw["completion"]),
    cacheRead: perMillion(raw["input_cache_read"]),
    cacheWrite: perMillion(raw["input_cache_write"]),
    reasoning: perMillion(raw["internal_reasoning"]),
  };
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function structuredSupport(parameters: readonly string[]): boolean | null {
  if (parameters.length === 0) return null;
  return parameters.some((parameter) => STRUCTURED_PARAMETERS.includes(parameter));
}

function parseCatalogModel(raw: unknown): CatalogModel | null {
  if (!isRecord(raw)) return null;
  const id = stringOrNull(raw["id"]);
  if (id === null) return null;
  const parameters = stringList(raw["supported_parameters"]);
  const topProvider = isRecord(raw["top_provider"]) ? raw["top_provider"] : null;
  return {
    id,
    name: stringOrNull(raw["name"]) ?? id,
    contextLength: numberOrNull(raw["context_length"]),
    maxCompletionTokens:
      topProvider === null ? null : numberOrNull(topProvider["max_completion_tokens"]),
    pricing: parsePricing(raw["pricing"]),
    supportedParameters: parameters,
    structuredSupport: structuredSupport(parameters),
  };
}

export function parseCatalog(raw: unknown): readonly CatalogModel[] {
  if (!isRecord(raw) || !Array.isArray(raw["data"])) return [];
  return raw["data"]
    .map(parseCatalogModel)
    .filter((model): model is CatalogModel => model !== null);
}

function parsePercentiles(raw: unknown): Percentiles | null {
  if (!isRecord(raw)) return null;
  const percentiles: Percentiles = {
    p50: numberOrNull(raw["p50"]),
    p75: numberOrNull(raw["p75"]),
    p90: numberOrNull(raw["p90"]),
    p99: numberOrNull(raw["p99"]),
  };
  return Object.values(percentiles).every((value) => value === null) ? null : percentiles;
}

function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseEndpoint(raw: unknown): UpstreamEndpoint | null {
  if (!isRecord(raw)) return null;
  const providerName =
    stringOrNull(raw["provider_name"]) ?? stringOrNull(raw["name"]) ?? "Unknown provider";
  const parameters = stringList(raw["supported_parameters"]);
  return {
    // `tag` is the exact slug provider.order accepts (incl. variants).
    slug: stringOrNull(raw["tag"]) ?? slugFromName(providerName),
    providerName,
    pricing: parsePricing(raw["pricing"]),
    contextLength: numberOrNull(raw["context_length"]),
    maxCompletionTokens: numberOrNull(raw["max_completion_tokens"]),
    supportedParameters: parameters,
    quantization: stringOrNull(raw["quantization"]),
    status: numberOrNull(raw["status"]),
    uptimeLast30m: numberOrNull(raw["uptime_last_30m"]),
    latencyMs: parsePercentiles(raw["latency_last_30m"]),
    throughputTokPerSec: parsePercentiles(raw["throughput_last_30m"]),
  };
}

export function parseEndpoints(raw: unknown): readonly UpstreamEndpoint[] {
  if (!isRecord(raw) || !isRecord(raw["data"]) || !Array.isArray(raw["data"]["endpoints"])) {
    return [];
  }
  return raw["data"]["endpoints"]
    .map(parseEndpoint)
    .filter((endpoint): endpoint is UpstreamEndpoint => endpoint !== null);
}
