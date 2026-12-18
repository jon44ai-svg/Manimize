import { issue, type ValidationIssue } from "./envelope.js";

/**
 * Pull one JSON value out of raw model text: bare JSON, a fenced block, or
 * JSON surrounded by prose (first "{" to last "}"). Never throws.
 */

export type ExtractResult =
  | { readonly ok: true; readonly value: unknown; readonly json: string }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

function tryParse(json: string): ExtractResult | null {
  try {
    const value: unknown = JSON.parse(json);
    return { ok: true, value, json };
  } catch {
    return null;
  }
}

function fencedBody(text: string): string | null {
  const match = /```(?:json)?\s*\n?([\s\S]*?)```/.exec(text);
  if (match === null) return null;
  const body = match[1];
  return body === undefined ? null : body.trim();
}

export function extractJson(text: string): ExtractResult {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: false, issues: [issue("no_json", "$", "model output was empty")] };
  }
  const candidates: string[] = [];
  const fenced = fencedBody(trimmed);
  if (fenced !== null) candidates.push(fenced);
  candidates.push(trimmed);
  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(trimmed.slice(first, last + 1));
  for (const candidate of candidates) {
    const parsed = tryParse(candidate);
    if (parsed !== null) return parsed;
  }
  const code = first >= 0 ? "invalid_json" : "no_json";
  const message =
    first >= 0 ? "output contains braces but is not valid JSON" : "output contains no JSON object";
  return { ok: false, issues: [issue(code, "$", message)] };
}
