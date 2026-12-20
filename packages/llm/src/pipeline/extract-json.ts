import { AUTO_FIX_KINDS, issue, type AutoFix, type AutoFixKind } from "./envelope.js";
import type { ValidationIssue } from "./envelope.js";
import { balancedObject, escapeControlChars, stripTrailingCommas } from "./salvage-json.js";
import { closeTruncatedJson } from "./truncated-json.js";

/**
 * Pull one JSON value out of raw model text, salvaging deterministically
 * first: fences, prose, trailing commas, control characters, truncation.
 * Every salvage used is reported in autoFixes. Never throws.
 */

export type ExtractResult =
  | {
      readonly ok: true;
      readonly value: unknown;
      readonly json: string;
      readonly autoFixes: readonly AutoFix[];
    }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

interface Candidate {
  readonly json: string;
  readonly fixes: readonly AutoFix[];
}

function fix(kind: AutoFixKind, message: string): AutoFix {
  return { kind, path: "$", message };
}

function tryParse(candidate: Candidate): ExtractResult | null {
  try {
    const value: unknown = JSON.parse(candidate.json);
    return { ok: true, value, json: candidate.json, autoFixes: candidate.fixes };
  } catch {
    return null;
  }
}

function fencedBody(text: string): string | null {
  const closed = /```(?:json)?\s*\n?([\s\S]*?)```/.exec(text);
  if (closed !== null) return (closed[1] ?? "").trim();
  const unclosed = /```(?:json)?\s*\n?([\s\S]*)$/.exec(text);
  return unclosed === null ? null : (unclosed[1] ?? "").trim();
}

function baseCandidates(trimmed: string): Candidate[] {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  const add = (json: string, fixes: readonly AutoFix[]): void => {
    if (json === "" || seen.has(json)) return;
    seen.add(json);
    candidates.push({ json, fixes });
  };
  add(trimmed, []);
  const fenced = fencedBody(trimmed);
  if (fenced !== null) {
    add(fenced, [fix(AUTO_FIX_KINDS.fencedJson, "stripped markdown code fence")]);
  }
  const first = trimmed.indexOf("{");
  if (first >= 0) {
    const proseFix = [fix(AUTO_FIX_KINDS.proseTrimmed, "trimmed prose around the JSON object")];
    const balanced = balancedObject(trimmed, first);
    if (balanced !== null) add(balanced, proseFix);
    const last = trimmed.lastIndexOf("}");
    if (last > first) add(trimmed.slice(first, last + 1), proseFix);
    // Truncated output has no closing brace to slice to; keep the tail
    // as a candidate for the truncation-close salvage below.
    add(trimmed.slice(first), proseFix);
  }
  return candidates;
}

/** One salvage step beyond the base candidates, or null when it cannot help. */
function salvaged(candidate: Candidate): Candidate[] {
  const out: Candidate[] = [];
  const commas = stripTrailingCommas(candidate.json);
  if (commas.changed) {
    out.push({
      json: commas.text,
      fixes: [...candidate.fixes, fix(AUTO_FIX_KINDS.trailingCommas, "removed trailing commas")],
    });
  }
  const controls = escapeControlChars(candidate.json);
  if (controls.changed) {
    out.push({
      json: controls.text,
      fixes: [
        ...candidate.fixes,
        fix(AUTO_FIX_KINDS.controlCharsEscaped, "escaped raw control characters in strings"),
      ],
    });
  }
  const both = escapeControlChars(commas.text);
  if (commas.changed && both.changed) {
    const fixes = [
      ...candidate.fixes,
      fix(AUTO_FIX_KINDS.trailingCommas, "removed trailing commas"),
      fix(AUTO_FIX_KINDS.controlCharsEscaped, "escaped raw control characters in strings"),
    ];
    out.push({ json: both.text, fixes });
  }
  for (const source of [candidate, ...out]) {
    const closed = closeTruncatedJson(source.json);
    if (closed !== null && closed !== source.json) {
      out.push({
        json: closed,
        fixes: [
          ...source.fixes,
          fix(AUTO_FIX_KINDS.truncationClosed, "closed truncated JSON brackets/strings"),
        ],
      });
    }
  }
  return out;
}

export function extractJson(text: string): ExtractResult {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: false, issues: [issue("no_json", "$", "model output was empty")] };
  }
  const candidates = baseCandidates(trimmed);
  for (const candidate of candidates) {
    const parsed = tryParse(candidate);
    if (parsed !== null) return parsed;
  }
  for (const candidate of candidates) {
    for (const repaired of salvaged(candidate)) {
      const parsed = tryParse(repaired);
      if (parsed !== null) return parsed;
    }
  }
  const hasBraces = trimmed.includes("{");
  return {
    ok: false,
    issues: [
      issue(
        hasBraces ? "invalid_json" : "no_json",
        "$",
        hasBraces
          ? "output contains braces but is not valid JSON (salvage failed)"
          : "output contains no JSON object",
      ),
    ],
  };
}
