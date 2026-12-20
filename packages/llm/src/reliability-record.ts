import { RELIABILITY_LIMITS } from "./config.js";
import {
  MODEL_OUTCOMES,
  type ModelOutcome,
  type ModelReliabilityRecord,
  type ReliabilityStorageAdapter,
  type ReliabilityWarning,
} from "./reliability-types.js";

/**
 * Reliability record parsing (defensive: stored JSON is untrusted) and
 * the warning policy the model selector surfaces.
 */

function isModelOutcome(value: unknown): value is ModelOutcome {
  return typeof value === "string" && Object.values(MODEL_OUTCOMES).some((v) => v === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRecord(value: unknown): ModelReliabilityRecord | null {
  if (!isRecord(value)) return null;
  const { providerId, baseUrl, model, successes, failures, consecutiveFailures } = value;
  const { lastOutcome, updatedAt } = value;
  if (typeof providerId !== "string" || typeof model !== "string") return null;
  if (typeof successes !== "number" || typeof failures !== "number") return null;
  if (typeof consecutiveFailures !== "number" || typeof updatedAt !== "string") return null;
  if (!isModelOutcome(lastOutcome)) return null;
  return {
    providerId,
    baseUrl: typeof baseUrl === "string" ? baseUrl : "",
    model,
    successes,
    failures,
    consecutiveFailures,
    lastOutcome,
    updatedAt,
  };
}

export function loadRecords(adapter: ReliabilityStorageAdapter | null): ModelReliabilityRecord[] {
  if (adapter === null) return [];
  try {
    const raw = adapter.read();
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      const record = parseRecord(entry);
      return record === null ? [] : [record];
    });
  } catch {
    return [];
  }
}

export function warningFor(record: ModelReliabilityRecord): ReliabilityWarning | null {
  const samples = record.successes + record.failures;
  const failureRate = samples === 0 ? 0 : record.failures / samples;
  const rateWarn =
    samples >= RELIABILITY_LIMITS.minSamplesForWarning &&
    failureRate >= RELIABILITY_LIMITS.warningFailureRate;
  const streakWarn = record.consecutiveFailures >= RELIABILITY_LIMITS.warningConsecutiveFailures;
  if (!rateWarn && !streakWarn) return null;
  return {
    level: "warn",
    message:
      `${record.model} failed structured generation ${record.failures} of ${samples} turns ` +
      `(${record.consecutiveFailures} in a row, last: ${record.lastOutcome}). ` +
      "Consider a stronger model for scene generation.",
    successes: record.successes,
    failures: record.failures,
    consecutiveFailures: record.consecutiveFailures,
    failureRate,
    lastOutcome: record.lastOutcome,
  };
}
