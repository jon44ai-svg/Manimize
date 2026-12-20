import { EVAL_RESULTS_STORAGE_KEY } from "./config";
import { EVAL_CATEGORIES, type EvalResultRecord } from "./evalTypes";
import {
  defaultStorage,
  isRecord,
  numberOrNull,
  readJson,
  stringOrNull,
  writeJson,
  type StorageLike,
} from "./types";

/**
 * Eval result records persisted locally for the tradeoff view. Accepts
 * the harness output shapes: a bare record array, {records:[...]}, the
 * manimize.logs envelope {format, entries:[{evalRecord}]}, or
 * {eval:{records:[...]}}.
 */

function parseEvalRecord(raw: unknown): EvalResultRecord | null {
  if (!isRecord(raw)) return null;
  const taskId = stringOrNull(raw["taskId"]);
  const model = stringOrNull(raw["model"]);
  const category = EVAL_CATEGORIES.find((candidate) => candidate === raw["category"]);
  if (taskId === null || model === null || category === undefined) return null;
  return {
    taskId,
    category,
    providerId: stringOrNull(raw["providerId"]) ?? "unknown",
    model,
    validFirstTry: raw["validFirstTry"] === true,
    success: raw["success"] === true,
    repairs: numberOrNull(raw["repairs"]) ?? 0,
    inputTokens: numberOrNull(raw["inputTokens"]),
    outputTokens: numberOrNull(raw["outputTokens"]),
    costUsd: numberOrNull(raw["costUsd"]),
    wallMs: numberOrNull(raw["wallMs"]) ?? 0,
    detail: stringOrNull(raw["detail"]) ?? "",
    at: stringOrNull(raw["at"]) ?? "",
  };
}

function recordsFromList(list: readonly unknown[]): readonly EvalResultRecord[] {
  return list
    .map((item) =>
      isRecord(item) && isRecord(item["evalRecord"])
        ? parseEvalRecord(item["evalRecord"])
        : parseEvalRecord(item),
    )
    .filter((record): record is EvalResultRecord => record !== null);
}

export function parseEvalResults(raw: unknown): readonly EvalResultRecord[] {
  if (Array.isArray(raw)) return recordsFromList(raw);
  if (!isRecord(raw)) return [];
  if (Array.isArray(raw["records"])) return recordsFromList(raw["records"]);
  if (Array.isArray(raw["entries"])) return recordsFromList(raw["entries"]);
  if (isRecord(raw["eval"]) && Array.isArray(raw["eval"]["records"])) {
    return recordsFromList(raw["eval"]["records"]);
  }
  return [];
}

export function loadEvalResults(
  storage: StorageLike | null = defaultStorage(),
): readonly EvalResultRecord[] {
  return parseEvalResults(readJson(storage, EVAL_RESULTS_STORAGE_KEY));
}

export function saveEvalResults(
  records: readonly EvalResultRecord[],
  storage: StorageLike | null = defaultStorage(),
): void {
  writeJson(storage, EVAL_RESULTS_STORAGE_KEY, records);
}

/** Merge imported records, replacing same provider+model+task entries. */
export function mergeEvalResults(
  existing: readonly EvalResultRecord[],
  incoming: readonly EvalResultRecord[],
): readonly EvalResultRecord[] {
  const byKey = new Map(
    existing.map((record) => [`${record.providerId}::${record.model}::${record.taskId}`, record]),
  );
  for (const record of incoming) {
    byKey.set(`${record.providerId}::${record.model}::${record.taskId}`, record);
  }
  return [...byKey.values()];
}
