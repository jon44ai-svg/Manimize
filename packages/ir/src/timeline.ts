import type { Easing, NumericValue, SceneNode, Track } from "./schema.js";

/**
 * Timeline track sampling for the authoring->frame adapter.
 *
 * A track animates one numeric property of one node. Supported
 * properties: "opacity" (alias "style.opacity"), "transform.position.x|y|z",
 * "transform.scale.x|y|z", and "radius" (circle nodes). Unknown
 * properties are ignored, so newer scenes degrade instead of crashing.
 *
 * Interpolation: before the first keyframe and after the last, the
 * nearest keyframe value holds. Between keyframes the *destination*
 * keyframe's easing shapes the segment (authors put easeOut on the
 * keyframe they arrive at). Keyframe values may reference parameters,
 * resolved through the caller's resolver (slider values + defaults).
 */

export type ResolveNumericValue = (value: NumericValue) => number;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export function easingValue(easing: Easing, progress: number): number {
  const u = clamp01(progress);
  switch (easing) {
    case "linear":
      return u;
    case "easeIn":
      return u * u;
    case "easeOut":
      return 1 - (1 - u) * (1 - u);
    case "easeInOut":
      return u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) * (-2 * u + 2)) / 2;
    case "smoothstep":
      return u * u * (3 - 2 * u);
    case "step":
      return u < 1 ? 0 : 1;
  }
}

/** Value of one track at time t (seconds). Keyframes need not be sorted. */
export function trackValueAt(track: Track, t: number, resolve: ResolveNumericValue): number {
  const keyframes = [...track.keyframes].sort((a, b) => a.time - b.time);
  const first = keyframes[0];
  if (first === undefined) return 0;
  let previous = first;
  for (const keyframe of keyframes.slice(1)) {
    if (t <= keyframe.time) {
      if (t <= previous.time) return resolve(previous.value);
      const span = keyframe.time - previous.time;
      const progress = span === 0 ? 1 : (t - previous.time) / span;
      const eased = easingValue(keyframe.easing, progress);
      const from = resolve(previous.value);
      return from + (resolve(keyframe.value) - from) * eased;
    }
    previous = keyframe;
  }
  return resolve(previous.value);
}

function setAxis(vector: [number, number, number], axis: string, value: number): void {
  if (axis === "x") vector[0] = value;
  else if (axis === "y") vector[1] = value;
  else if (axis === "z") vector[2] = value;
}

function applyProperty(node: SceneNode, property: string, value: number): void {
  if (property === "opacity" || property === "style.opacity") {
    node.style.opacity = clamp01(value);
  } else if (property.startsWith("transform.position.")) {
    setAxis(node.transform.position, property.slice("transform.position.".length), value);
  } else if (property.startsWith("transform.scale.")) {
    setAxis(node.transform.scale, property.slice("transform.scale.".length), value);
  } else if (property === "radius" && node.kind === "circle") {
    node.radius = Math.max(0, value);
  }
}

/**
 * Node with every track targeting it applied at time t. Returns the
 * original node when no track targets it; otherwise a deep copy, so
 * the authoring scene is never mutated. Later tracks win per property.
 */
export function applyTracks(
  node: SceneNode,
  tracks: readonly Track[],
  t: number,
  resolve: ResolveNumericValue,
): SceneNode {
  const targeting = tracks.filter((track) => track.targetId === node.id);
  if (targeting.length === 0) return node;
  const animated = structuredClone(node);
  for (const track of targeting) {
    applyProperty(animated, track.property, trackValueAt(track, t, resolve));
  }
  return animated;
}
