import type { TaskType } from "./config";

/** A provider+model pair; favorites and stats key on both halves. */
export interface ModelRef {
  readonly providerId: string;
  readonly providerName: string;
  readonly model: string;
}

export function modelRefKey(ref: Pick<ModelRef, "providerId" | "model">): string {
  return `${ref.providerId}::${ref.model}`;
}

/** USD per 1M tokens; null = provider did not report that line. */
export interface PricingPerMillion {
  readonly input: number | null;
  readonly output: number | null;
  readonly cacheRead: number | null;
  readonly cacheWrite: number | null;
  readonly reasoning: number | null;
}

export const EMPTY_PRICING: PricingPerMillion = {
  input: null,
  output: null,
  cacheRead: null,
  cacheWrite: null,
  reasoning: null,
};

/** One catalog model as reported by a provider models API (OpenRouter). */
export interface CatalogModel {
  readonly id: string;
  readonly name: string;
  readonly contextLength: number | null;
  readonly maxCompletionTokens: number | null;
  readonly pricing: PricingPerMillion;
  readonly supportedParameters: readonly string[];
  /** True only when supported_parameters names a structured-output param. */
  readonly structuredSupport: boolean | null;
}

/** Percentile stats exactly as an upstream API reported them. */
export interface Percentiles {
  readonly p50: number | null;
  readonly p75: number | null;
  readonly p90: number | null;
  readonly p99: number | null;
}

/** One upstream endpoint serving a model (OpenRouter endpoints API). */
export interface UpstreamEndpoint {
  /** Provider slug for provider.order (endpoint `tag`, else provider name slug). */
  readonly slug: string;
  readonly providerName: string;
  readonly pricing: PricingPerMillion;
  readonly contextLength: number | null;
  readonly maxCompletionTokens: number | null;
  readonly supportedParameters: readonly string[];
  readonly quantization: string | null;
  /** 0 = operational, non-zero = degraded; null = unreported. */
  readonly status: number | null;
  readonly uptimeLast30m: number | null;
  /** Milliseconds to first token, provider-reported. */
  readonly latencyMs: Percentiles | null;
  /** Output tokens/second, provider-reported. */
  readonly throughputTokPerSec: Percentiles | null;
}

/** One completed turn, recorded locally (coordinator wires the call site). */
export interface TurnStatsRecord {
  readonly providerId: string;
  readonly model: string;
  readonly taskType: TaskType;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly wallMs: number;
  readonly attempts: number;
  readonly success: boolean;
  readonly at: string;
}

/** Minimal storage seam (localStorage in app, Map in tests). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function defaultStorage(): StorageLike | null {
  return typeof window === "undefined" ? null : window.localStorage;
}

export function readJson(storage: StorageLike | null, key: string): unknown {
  if (storage === null) return null;
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
}

export function writeJson(storage: StorageLike | null, key: string, value: unknown): void {
  if (storage === null) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota/private-mode: favorites/stats are best-effort sidecars.
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
