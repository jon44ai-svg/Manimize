import { RELIABILITY_LIMITS } from "./config.js";
import type { ProviderConfig } from "./types.js";
import { loadRecords, warningFor } from "./reliability-record.js";
import {
  MODEL_OUTCOMES,
  type ModelOutcome,
  type ModelReliabilityRecord,
  type ReliabilityStorageAdapter,
  type ReliabilityWarning,
} from "./reliability-types.js";

export {
  MODEL_OUTCOMES,
  type ModelOutcome,
  type ModelReliabilityRecord,
  type ReliabilityStorageAdapter,
  type ReliabilityWarning,
} from "./reliability-types.js";

/**
 * Per-model learned reliability: every generation turn records whether
 * the provider/model produced a valid structured envelope, persisted in
 * localStorage through a storage adapter seam (in-memory in tests/SSR).
 * The model selector consumes reliabilityWarning(provider, model) to
 * warn before Jo spends another turn on a model that keeps failing
 * structured output (deepseek-v4.1-flash / meta/muse, 2026-12-20).
 */

export interface ReliabilityStore {
  record(input: {
    readonly provider: ProviderConfig;
    readonly outcome: ModelOutcome;
    readonly at?: Date;
  }): ModelReliabilityRecord;
  lookup(provider: ProviderConfig | string, model: string): ModelReliabilityRecord | null;
  warning(provider: ProviderConfig | string, model: string): ReliabilityWarning | null;
}

export function createReliabilityStore(
  adapter: ReliabilityStorageAdapter | null,
): ReliabilityStore {
  let records = loadRecords(adapter);
  const persist = (): void => {
    if (adapter === null) return;
    try {
      adapter.write(JSON.stringify(records.slice(0, RELIABILITY_LIMITS.maxRecords)));
    } catch {
      // Storage full/blocked: reliability is advisory, never fail a turn.
    }
  };
  const lookup: ReliabilityStore["lookup"] = (provider, model) => {
    const providerId = typeof provider === "string" ? provider : provider.id;
    const baseUrl = typeof provider === "string" ? null : provider.baseUrl;
    return (
      records.find(
        (record) =>
          record.providerId === providerId &&
          record.model === model &&
          (baseUrl === null || record.baseUrl === baseUrl || record.baseUrl === ""),
      ) ?? null
    );
  };
  return {
    record({ provider, outcome, at }) {
      const existing = lookup(provider, provider.model);
      const succeeded = outcome === MODEL_OUTCOMES.success;
      const record: ModelReliabilityRecord = {
        providerId: provider.id,
        baseUrl: provider.baseUrl,
        model: provider.model,
        successes: (existing?.successes ?? 0) + (succeeded ? 1 : 0),
        failures: (existing?.failures ?? 0) + (succeeded ? 0 : 1),
        consecutiveFailures: succeeded ? 0 : (existing?.consecutiveFailures ?? 0) + 1,
        lastOutcome: outcome,
        updatedAt: (at ?? new Date()).toISOString(),
      };
      records = [
        record,
        ...records.filter(
          (entry) => !(entry.providerId === record.providerId && entry.model === record.model),
        ),
      ].slice(0, RELIABILITY_LIMITS.maxRecords);
      persist();
      return record;
    },
    lookup,
    warning(provider, model) {
      const record = lookup(provider, model);
      return record === null ? null : warningFor(record);
    },
  };
}
