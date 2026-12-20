import {
  LOCAL_STATS_SAMPLE_CAP,
  LOCAL_STATS_STORAGE_KEY,
  TASK_TYPES,
  type TaskType,
} from "./config";
import {
  defaultStorage,
  isRecord,
  modelRefKey,
  numberOrNull,
  readJson,
  stringOrNull,
  writeJson,
  type StorageLike,
  type TurnStatsRecord,
} from "./types";

/**
 * Locally measured turn stats: rolling samples per provider+model+task
 * type in a localStorage sidecar. `recordTurnStats` is the API the
 * coordinator wires at turn completion (see docs/MODEL-INTELLIGENCE.md);
 * nothing here phones home.
 */

export type LocalStatsStore = Readonly<Record<string, readonly TurnStatsRecord[]>>;

function statsBucketKey(providerId: string, model: string, taskType: TaskType): string {
  return `${modelRefKey({ providerId, model })}::${taskType}`;
}

function parseRecord(raw: unknown): TurnStatsRecord | null {
  if (!isRecord(raw)) return null;
  const providerId = stringOrNull(raw["providerId"]);
  const model = stringOrNull(raw["model"]);
  const taskType = TASK_TYPES.find((type) => type === raw["taskType"]);
  const wallMs = numberOrNull(raw["wallMs"]);
  if (providerId === null || model === null || taskType === undefined || wallMs === null) {
    return null;
  }
  return {
    providerId,
    model,
    taskType,
    inputTokens: numberOrNull(raw["inputTokens"]),
    outputTokens: numberOrNull(raw["outputTokens"]),
    costUsd: numberOrNull(raw["costUsd"]),
    wallMs,
    attempts: numberOrNull(raw["attempts"]) ?? 1,
    success: raw["success"] === true,
    at: stringOrNull(raw["at"]) ?? "",
  };
}

function parseLocalStats(raw: unknown): LocalStatsStore {
  if (!isRecord(raw)) return {};
  const store: Record<string, readonly TurnStatsRecord[]> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Array.isArray(value)) continue;
    const records = value
      .map(parseRecord)
      .filter((record): record is TurnStatsRecord => record !== null)
      .slice(-LOCAL_STATS_SAMPLE_CAP);
    if (records.length > 0) store[key] = records;
  }
  return store;
}

export function loadLocalStats(storage: StorageLike | null = defaultStorage()): LocalStatsStore {
  return parseLocalStats(readJson(storage, LOCAL_STATS_STORAGE_KEY));
}

/** Pure append with rolling cap; returns the next store. */
export function appendTurnStats(store: LocalStatsStore, record: TurnStatsRecord): LocalStatsStore {
  const key = statsBucketKey(record.providerId, record.model, record.taskType);
  const bucket = [...(store[key] ?? []), record].slice(-LOCAL_STATS_SAMPLE_CAP);
  return { ...store, [key]: bucket };
}

/**
 * Record one completed turn (persisted immediately). Call once per turn
 * with the provider-reported usage and measured wall time; nulls stay
 * null when the provider reported nothing.
 */
export function recordTurnStats(
  record: TurnStatsRecord,
  storage: StorageLike | null = defaultStorage(),
): LocalStatsStore {
  const next = appendTurnStats(loadLocalStats(storage), record);
  writeJson(storage, LOCAL_STATS_STORAGE_KEY, next);
  return next;
}

export function samplesFor(
  store: LocalStatsStore,
  providerId: string,
  model: string,
  taskType: TaskType,
): readonly TurnStatsRecord[] {
  return store[statsBucketKey(providerId, model, taskType)] ?? [];
}

/** All samples for a provider+model across task types. */
export function samplesForModel(
  store: LocalStatsStore,
  providerId: string,
  model: string,
): readonly TurnStatsRecord[] {
  return TASK_TYPES.flatMap((taskType) => samplesFor(store, providerId, model, taskType));
}

export interface LocalSpeed {
  readonly sampleSize: number;
  /** Median output tokens/second across samples that reported tokens. */
  readonly throughputTokPerSec: number | null;
  readonly medianWallMs: number | null;
  readonly successRate: number | null;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] ?? upper) + upper) / 2;
}

export function quantile(values: readonly number[], q: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[index] ?? null;
}

export function localSpeed(samples: readonly TurnStatsRecord[]): LocalSpeed {
  const throughputs = samples
    .filter((sample) => sample.outputTokens !== null && sample.wallMs > 0)
    .map((sample) => ((sample.outputTokens ?? 0) / sample.wallMs) * 1_000);
  return {
    sampleSize: samples.length,
    throughputTokPerSec: median(throughputs),
    medianWallMs: median(samples.map((sample) => sample.wallMs)),
    successRate:
      samples.length === 0
        ? null
        : samples.filter((sample) => sample.success).length / samples.length,
  };
}
