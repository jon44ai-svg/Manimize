import { AUTO_FIX_KINDS, type AutoFix } from "./envelope.js";
import { isObject } from "./json-value.js";
import type { JsonObject } from "./json-value.js";

/**
 * Id bookkeeping for deterministic pre-repair: declared-id listing and
 * duplicate-id renaming (ids are unique across parameters, nodes and
 * tracks; references keep pointing at the first declaration).
 */

function renameDuplicates(
  items: readonly unknown[],
  path: string,
  seen: Set<string>,
  fixes: AutoFix[],
): void {
  items.forEach((item, index) => {
    if (!isObject(item) || typeof item["id"] !== "string") return;
    const id = item["id"];
    if (!seen.has(id)) {
      seen.add(id);
      return;
    }
    let suffix = 2;
    while (seen.has(`${id}-${suffix}`)) suffix += 1;
    const renamed = `${id}-${suffix}`;
    item["id"] = renamed;
    seen.add(renamed);
    fixes.push({
      kind: AUTO_FIX_KINDS.duplicateIdRenamed,
      path: `${path}[${index}].id`,
      message: `renamed duplicate id "${id}" to "${renamed}" (references keep the first)`,
    });
  });
}

/** Ids are unique across parameters, nodes and tracks (ir semantic rule). */
export function renameDuplicateIds(scene: JsonObject, fixes: AutoFix[]): void {
  const seen = new Set<string>();
  const parameters = scene["parameters"];
  const nodes = scene["nodes"];
  const timeline = scene["timeline"];
  if (Array.isArray(parameters)) renameDuplicates(parameters, "scene.parameters", seen, fixes);
  if (Array.isArray(nodes)) renameDuplicates(nodes, "scene.nodes", seen, fixes);
  if (isObject(timeline) && Array.isArray(timeline["tracks"])) {
    renameDuplicates(timeline["tracks"], "scene.timeline.tracks", seen, fixes);
  }
}

/** Declared string ids of a parameters/nodes/tracks array, in order. */
export function idsOf(items: readonly unknown[]): string[] {
  const ids: string[] = [];
  for (const item of items) {
    if (isObject(item) && typeof item["id"] === "string") ids.push(item["id"]);
  }
  return ids;
}
