import { validateScene, type Scene } from "@manimize/ir";
import type { DecisionLogEntry } from "@manimize/llm";
import type {
  GenerationEventView,
  GenerationKind,
  GenerationOutcomeView,
  UsageView,
} from "./types";

/**
 * Defensive normalization at the sibling-stream seams (llm pipeline,
 * storage, transfer). Inputs are `unknown`: fields are read only when they
 * have the expected primitive shape, scenes are re-validated through the IR
 * schema, and anything unrecognized degrades to an explicit null/empty
 * instead of crashing the page.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asScene(value: unknown): Scene | null {
  if (!isRecord(value)) return null;
  const result = validateScene(value);
  return result.ok ? result.scene : null;
}

function asUsage(value: unknown): UsageView | null {
  if (!isRecord(value)) return null;
  const inputTokens = asNumber(value["inputTokens"] ?? value["input_tokens"]);
  const outputTokens = asNumber(value["outputTokens"] ?? value["output_tokens"]);
  if (inputTokens === null && outputTokens === null) return null;
  return { inputTokens, outputTokens };
}

const DECISION_POINTS: readonly DecisionLogEntry["point"][] = [
  "injection-guard",
  "intent-routing",
  "template-ranking",
  "repair-triage",
  "quality-gate",
];

function asDecisionPoint(value: unknown): DecisionLogEntry["point"] | null {
  for (const point of DECISION_POINTS) {
    if (value === point) return point;
  }
  return null;
}

function asDecisionEntry(value: unknown): DecisionLogEntry | null {
  if (!isRecord(value)) return null;
  const point = asDecisionPoint(value["point"]);
  const summary = asString(value["summary"]);
  if (point === null || summary === null) return null;
  const probabilities: Record<string, number> = {};
  const rawProbabilities = value["probabilities"];
  if (isRecord(rawProbabilities)) {
    for (const [key, probability] of Object.entries(rawProbabilities)) {
      const parsed = asNumber(probability);
      if (parsed !== null) probabilities[key] = parsed;
    }
  }
  return {
    id: asString(value["id"]) ?? `${point}-${summary}`,
    at: asString(value["at"]) ?? new Date().toISOString(),
    point,
    source: value["source"] === "jev" ? "jev" : "fallback",
    summary,
    probabilities,
    latencyMs: asNumber(value["latencyMs"]) ?? 0,
  };
}

export function asDecisionLog(value: unknown): readonly DecisionLogEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: DecisionLogEntry[] = [];
  for (const item of value) {
    const entry = asDecisionEntry(item);
    if (entry !== null) entries.push(entry);
  }
  return entries;
}

function asKind(value: unknown): GenerationKind {
  if (
    value === "scene" ||
    value === "patch" ||
    value === "explain" ||
    value === "clarify" ||
    value === "error"
  ) {
    return value;
  }
  return "unknown";
}

export function normalizeOutcome(value: unknown): GenerationOutcomeView {
  const record = isRecord(value) ? value : {};
  return {
    kind: asKind(record["kind"]),
    scene: asScene(record["scene"]),
    text: asString(record["text"]) ?? asString(record["message"]),
    note: asString(record["note"]),
    rawText: asString(record["rawText"]) ?? asString(record["raw"]),
    usage: asUsage(record["usage"]),
    decisionLog: asDecisionLog(record["decisionLog"] ?? record["decisions"]),
    templateHint: asString(record["templateHint"]) ?? asString(record["templateId"]),
  };
}

export function normalizeEvent(value: unknown): GenerationEventView {
  if (!isRecord(value)) return { type: "ignored" };
  const type = asString(value["type"]) ?? asString(value["kind"]);
  const delta =
    asString(value["delta"]) ??
    asString(value["textDelta"]) ??
    (type === "delta" ? asString(value["text"]) : null);
  if ((type === "text-delta" || type === "delta" || type === "token") && delta !== null) {
    return { type: "text-delta", delta };
  }
  const scene = asScene(value["scene"] ?? value["partialScene"]);
  if ((type === "partial-scene" || type === "partial" || type === "scene") && scene !== null) {
    return { type: "partial-scene", scene };
  }
  const entry = asDecisionEntry(value["entry"] ?? value["decision"]);
  if ((type === "decision" || type === "decision-log") && entry !== null) {
    return { type: "decision", entry };
  }
  const usage = asUsage(value["usage"]);
  if (type === "usage" && usage !== null) return { type: "usage", usage };
  const message =
    asString(value["message"]) ?? asString(value["status"]) ?? asString(value["state"]);
  if (message !== null) return { type: "status", message };
  return { type: "ignored" };
}
