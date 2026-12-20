import { AUTO_FIX_DEFAULTS } from "../config.js";
import { AUTO_FIX_KINDS, type AutoFix } from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";

/**
 * Default-filling half of deterministic pre-repair: required scene/node
 * fields the schema cannot default, parameter range sanity, and
 * duplicate-id renaming. Reference fixes live in scene-auto-fix.ts.
 * Mutates the cloned scene document it is handed; every change is
 * appended to `fixes`.
 */

const D = AUTO_FIX_DEFAULTS;

function filled(fixes: AutoFix[], path: string, message: string): void {
  fixes.push({ kind: AUTO_FIX_KINDS.defaultFilled, path, message });
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function fillSceneDefaults(scene: JsonObject, fixes: AutoFix[]): void {
  // A stub scene (no nodes yet — truncated stream, {version:1} shell)
  // must stay invalid: filling every default would render a blank scene
  // and suppress the repair that would have produced the real one.
  const nodes = scene["nodes"];
  if (!Array.isArray(nodes) || nodes.length === 0) return;
  if (scene["version"] === undefined) {
    scene["version"] = 1;
    filled(fixes, "scene.version", "filled missing version with 1");
  }
  if (typeof scene["id"] !== "string" || scene["id"] === "") {
    scene["id"] = D.sceneId;
    filled(fixes, "scene.id", `filled missing scene id with "${D.sceneId}"`);
  }
  if (typeof scene["title"] !== "string" || scene["title"].trim() === "") {
    scene["title"] = D.sceneTitle;
    filled(fixes, "scene.title", `filled missing title with "${D.sceneTitle}"`);
  }
  if (!isObject(scene["size"])) {
    scene["size"] = { width: D.sceneWidth, height: D.sceneHeight };
    filled(fixes, "scene.size", `filled missing size with ${D.sceneWidth}x${D.sceneHeight}`);
  }
  if (!isObject(scene["timeline"])) {
    scene["timeline"] = { duration: D.durationSeconds, tracks: [] };
    filled(fixes, "scene.timeline", `filled missing timeline (${D.durationSeconds}s, no tracks)`);
  } else if (!isFiniteNumber(scene["timeline"]["duration"])) {
    scene["timeline"]["duration"] = D.durationSeconds;
    filled(fixes, "scene.timeline.duration", `filled duration with ${D.durationSeconds}s`);
  }
  if (!Array.isArray(scene["parameters"])) scene["parameters"] = [];
  const timeline = scene["timeline"];
  if (isObject(timeline) && !Array.isArray(timeline["tracks"])) timeline["tracks"] = [];
}

const NODE_DEFAULTS: Readonly<Record<string, readonly (readonly [string, unknown])[]>> = {
  axes: [
    ["xRange", D.axisRange],
    ["yRange", D.axisRange],
  ],
  plot: [["domain", D.plotDomain]],
  circle: [["radius", D.circleRadius]],
  vector: [["to", [1, 0, 0]]],
  line: [["points", [[0, 0, 0], [1, 0, 0]]]],
  group: [["childIds", []]],
};

export function fillNodeDefaults(nodes: readonly unknown[], fixes: AutoFix[]): void {
  nodes.forEach((node, index) => {
    if (!isObject(node) || typeof node["kind"] !== "string") return;
    for (const [field, value] of NODE_DEFAULTS[node["kind"]] ?? []) {
      if (node[field] === undefined) {
        node[field] = structuredClone(value);
        filled(fixes, `scene.nodes[${index}].${field}`, `filled missing ${field} with a default`);
      }
    }
  });
}

/** min<max and default inside [min,max], by swapping/clamping. */
export function fixParameterRanges(parameters: readonly unknown[], fixes: AutoFix[]): void {
  parameters.forEach((parameter, index) => {
    if (!isObject(parameter)) return;
    const min = parameter["min"];
    const max = parameter["max"];
    if (!isFiniteNumber(min) || !isFiniteNumber(max)) return;
    if (min > max) {
      parameter["min"] = max;
      parameter["max"] = min;
      filled(fixes, `scene.parameters[${index}]`, "swapped inverted min/max");
    } else if (min === max) {
      parameter["max"] = min + 1;
      filled(fixes, `scene.parameters[${index}]`, "widened empty min/max range");
    }
    const low = parameter["min"];
    const high = parameter["max"];
    const fallback = parameter["default"];
    if (isFiniteNumber(low) && isFiniteNumber(high)) {
      if (!isFiniteNumber(fallback)) {
        parameter["default"] = low;
        filled(fixes, `scene.parameters[${index}].default`, "filled missing default with min");
      } else if (fallback < low || fallback > high) {
        parameter["default"] = Math.min(high, Math.max(low, fallback));
        filled(fixes, `scene.parameters[${index}].default`, "clamped default into [min, max]");
      }
    }
  });
}

function renameDuplicates(items: readonly unknown[], path: string, seen: Set<string>, fixes: AutoFix[]): void {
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
