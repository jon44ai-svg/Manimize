import { asNumber, asString, isRecord } from "./normalizeBase";
import type { UsageView } from "./types";

/**
 * Usage/status normalization at the llm seam (split from normalize.ts).
 * Adapts any usage shape to the frozen TokenUsage view: camelCase (llm
 * package) and snake_case (raw provider payloads) spellings, missing
 * fields become explicit nulls. A record with every field null still
 * returns an object — "provider omitted usage", distinct from no
 * usage object at all (null).
 */
export function asUsage(value: unknown): UsageView | null {
  if (!isRecord(value)) return null;
  return {
    inputTokens: asNumber(value["inputTokens"] ?? value["input_tokens"] ?? value["prompt_tokens"]),
    outputTokens: asNumber(
      value["outputTokens"] ?? value["output_tokens"] ?? value["completion_tokens"],
    ),
    costUsd: asNumber(value["costUsd"] ?? value["cost_usd"] ?? value["cost"]),
    reasoningTokens: asNumber(value["reasoningTokens"] ?? value["reasoning_tokens"]),
  };
}

/** Pipeline FSM states -> human status line / turn-trail labels. */
export const STATUS_LABELS: Readonly<Record<string, string>> = {
  idle: "Ready",
  guarding: "Checking prompt…",
  routing: "Routing…",
  generating: "Generating…",
  validating: "Validating scene…",
  repairing: "Repairing scene…",
  quality: "Quality check…",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function asIssues(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  const issues: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.length > 0) {
      issues.push(item);
    } else if (isRecord(item)) {
      const message = asString(item["message"]);
      const path = asString(item["path"]);
      if (message !== null) issues.push(path === null ? message : `${path}: ${message}`);
    }
  }
  return issues;
}
