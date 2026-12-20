import { resolveIdAlias } from "./auto-fix-alias.js";
import { AUTO_FIX_KINDS, type AutoFix } from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";

/**
 * Track/child reference fixes for deterministic pre-repair: retarget
 * obvious id aliases, drop references to unknown nodes, normalize
 * keyframes (sort/clamp), easings and property names. Mutates the cloned
 * scene document; every change is appended to `fixes`.
 */

const EASING_ALIASES: Readonly<Record<string, string>> = {
  "ease-in": "easeIn",
  "ease-out": "easeOut",
  "ease-in-out": "easeInOut",
  easein: "easeIn",
  easeout: "easeOut",
  easeinout: "easeInOut",
};
const VALID_EASINGS = new Set(["linear", "easeIn", "easeOut", "easeInOut", "smoothstep", "step"]);
const PROPERTY_ALIASES: Readonly<Record<string, string>> = {
  "position.x": "transform.position.x",
  "position.y": "transform.position.y",
  "position.z": "transform.position.z",
  "scale.x": "transform.scale.x",
  "scale.y": "transform.scale.y",
  "scale.z": "transform.scale.z",
};

function fixKeyframes(track: JsonObject, path: string, duration: number, fixes: AutoFix[]): void {
  const keyframes = track["keyframes"];
  if (!Array.isArray(keyframes)) return;
  let changed = false;
  for (const keyframe of keyframes) {
    if (!isObject(keyframe)) continue;
    const time = keyframe["time"];
    if (typeof time === "number" && (time < 0 || time > duration)) {
      keyframe["time"] = Math.min(duration, Math.max(0, time));
      changed = true;
    }
    const easing = keyframe["easing"];
    if (typeof easing === "string" && !VALID_EASINGS.has(easing)) {
      const alias = EASING_ALIASES[easing.toLowerCase()];
      if (alias !== undefined) keyframe["easing"] = alias;
      else delete keyframe["easing"];
      fixes.push({
        kind: AUTO_FIX_KINDS.easingFixed,
        path: `${path}.keyframes`,
        message:
          alias === undefined
            ? `dropped unknown easing "${easing}" (schema default applies)`
            : `mapped easing "${easing}" to "${alias}"`,
      });
    }
  }
  const sorted = [...keyframes].sort((a, b) => {
    const timeA = isObject(a) && typeof a["time"] === "number" ? a["time"] : 0;
    const timeB = isObject(b) && typeof b["time"] === "number" ? b["time"] : 0;
    return timeA - timeB;
  });
  if (sorted.some((keyframe, index) => keyframe !== keyframes[index])) changed = true;
  track["keyframes"] = sorted;
  if (changed) {
    fixes.push({
      kind: AUTO_FIX_KINDS.keyframesFixed,
      path: `${path}.keyframes`,
      message: "sorted keyframes by time and clamped times into the timeline",
    });
  }
}

export function fixTracks(scene: JsonObject, nodeIds: readonly string[], fixes: AutoFix[]): void {
  const timeline = scene["timeline"];
  if (!isObject(timeline) || !Array.isArray(timeline["tracks"])) return;
  const duration = typeof timeline["duration"] === "number" ? timeline["duration"] : 0;
  const kept: unknown[] = [];
  timeline["tracks"].forEach((track, index) => {
    const path = `scene.timeline.tracks[${index}]`;
    if (!isObject(track) || typeof track["targetId"] !== "string") {
      kept.push(track);
      return;
    }
    const target = track["targetId"];
    if (!nodeIds.includes(target)) {
      const alias = resolveIdAlias(target, nodeIds);
      if (alias === null) {
        fixes.push({
          kind: AUTO_FIX_KINDS.trackDropped,
          path: `${path}.targetId`,
          message: `dropped track "${String(track["id"])}" targeting unknown node "${target}"`,
        });
        return;
      }
      track["targetId"] = alias;
      fixes.push({
        kind: AUTO_FIX_KINDS.referenceRetargeted,
        path: `${path}.targetId`,
        message: `retargeted track from unknown node "${target}" to "${alias}"`,
      });
    }
    const property = track["property"];
    if (typeof property === "string" && PROPERTY_ALIASES[property] !== undefined) {
      track["property"] = PROPERTY_ALIASES[property];
    }
    fixKeyframes(track, path, duration, fixes);
    kept.push(track);
  });
  timeline["tracks"] = kept;
}

export function fixChildren(
  nodes: readonly unknown[],
  nodeIds: readonly string[],
  fixes: AutoFix[],
): void {
  nodes.forEach((node, index) => {
    if (!isObject(node) || node["kind"] !== "group" || !Array.isArray(node["childIds"])) return;
    const kept: unknown[] = [];
    for (const childId of node["childIds"]) {
      if (typeof childId !== "string" || nodeIds.includes(childId)) {
        kept.push(childId);
        continue;
      }
      const alias = resolveIdAlias(childId, nodeIds);
      if (alias === null) {
        fixes.push({
          kind: AUTO_FIX_KINDS.childDropped,
          path: `scene.nodes[${index}].childIds`,
          message: `dropped unknown child "${childId}" from group "${String(node["id"])}"`,
        });
      } else {
        kept.push(alias);
        fixes.push({
          kind: AUTO_FIX_KINDS.referenceRetargeted,
          path: `scene.nodes[${index}].childIds`,
          message: `retargeted group child "${childId}" to "${alias}"`,
        });
      }
    }
    node["childIds"] = kept;
  });
}
