import { PIPELINE_CONFIG } from "./config.js";
import type { ValidationIssue } from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";

/**
 * Failing-fragment extraction for compact repair turns: the smallest
 * scene subtrees the validation issues point at, plus declared id lists,
 * so a repair call never needs the whole scene resent.
 */

export function idList(items: unknown, withKind: boolean): string {
  if (!Array.isArray(items)) return "(none)";
  const ids: string[] = [];
  for (const item of items) {
    if (!isObject(item) || typeof item["id"] !== "string") continue;
    ids.push(
      withKind && typeof item["kind"] === "string" ? `${item["id"]} (${item["kind"]})` : item["id"],
    );
  }
  return ids.length === 0 ? "(none)" : ids.join(", ");
}

/** Value at a dotted issue path's parent, e.g. scene.timeline.tracks[3]. */
function fragmentAt(scene: JsonObject, path: string): { label: string; json: string } | null {
  const tokens = path
    .replace(/^scene\.?/, "")
    .split(/\.|\[|\]/)
    .filter((token) => token !== "");
  if (tokens.length === 0) return null;
  let current: unknown = scene;
  for (const token of tokens.slice(0, -1)) {
    if (Array.isArray(current)) current = current[Number(token)];
    else if (isObject(current)) current = current[token];
    else return null;
    if (current === undefined) return null;
  }
  const label = tokens.slice(0, -1).join(".") || "scene";
  const json = JSON.stringify(current);
  return json === undefined ? null : { label, json };
}

export function fragments(scene: JsonObject, issues: readonly ValidationIssue[]): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  let budget = PIPELINE_CONFIG.repairFragmentMaxChars;
  for (const entry of issues) {
    const fragment = fragmentAt(scene, entry.path);
    if (fragment === null || seen.has(fragment.label)) continue;
    seen.add(fragment.label);
    const json =
      fragment.json.length > budget
        ? `${fragment.json.slice(0, budget)}…[truncated]`
        : fragment.json;
    parts.push(`${fragment.label}: ${json}`);
    budget -= json.length;
    if (budget <= 0) break;
  }
  return parts.join("\n");
}
