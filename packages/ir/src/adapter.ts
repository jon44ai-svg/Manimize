import { adaptNode, resolveNumericValue, type ParamValues } from "./adapt-node.js";
import type { Bounds, ParamDef, SceneIR, SceneNode as FrameNode } from "./frame.js";
import type { NumericValue, Scene } from "./schema.js";
import { applyTracks } from "./timeline.js";
import { effectiveDurationSeconds, playbackToSceneSeconds } from "./timeline-edit.js";

/**
 * Authoring IR -> Frame IR adapter (the seam between the two IR layers).
 *
 * `Scene` (schema.ts) is the saved/shared artifact: declared parameters,
 * timeline tracks, plot expressions. `SceneIR` (frame.ts) is one sampled
 * frame of concrete geometry that renderers draw. Templates produce frame
 * IR directly from (params, t); this adapter does the same for an
 * authoring scene so LLM-emitted scenes render through the identical port.
 *
 * Plot expressions are sampled with the safe evaluator (expression.ts,
 * samples capped — see adapt-node.ts) and timeline tracks are
 * interpolated at `t` (see timeline.ts for supported properties and the
 * easing convention) before each node is adapted.
 */

/**
 * Sample an authoring scene into one renderable frame.
 * `params` overrides declared parameter defaults (slider values);
 * `t` is PLAYBACK seconds (default 0, so two-argument callers get the
 * opening frame, tracks included). Tempo converts it to scene time
 * (scene = t * tempo); with tempo absent/1 the two clocks coincide,
 * so pre-tempo callers are unaffected.
 */
export function sceneToFrame(scene: Scene, params: ParamValues = {}, t = 0): SceneIR {
  const defaults = new Map(scene.parameters.map((p) => [p.id, p.default]));
  const resolve = (value: NumericValue): number => resolveNumericValue(value, params, defaults);
  const time = playbackToSceneSeconds(scene, Number.isFinite(t) ? t : 0);
  const nodes: FrameNode[] = [];
  let bounds: Bounds | undefined;
  for (const node of scene.nodes) {
    const animated = applyTracks(node, scene.timeline.tracks, time, resolve);
    const adapted = adaptNode(animated, params, defaults);
    if (adapted === undefined) continue;
    nodes.push(adapted);
    if (adapted.kind === "axes" && bounds === undefined) bounds = adapted.bounds;
  }
  const aspect = scene.size.width / scene.size.height;
  const frameParams: ParamDef[] = scene.parameters.map((p) => ({
    key: p.id,
    label: p.label,
    min: p.min,
    max: p.max,
    step: p.step ?? (p.max - p.min) / 100,
    default: p.default,
    ...(p.unit !== undefined ? { unit: p.unit } : {}),
  }));
  return {
    version: 1,
    id: scene.id,
    title: scene.title,
    background: scene.background,
    bounds: bounds ?? { xMin: -4.5 * aspect, xMax: 4.5 * aspect, yMin: -4.5, yMax: 4.5 },
    timeline: { duration: effectiveDurationSeconds(scene), loop: true, fps: scene.fps },
    params: frameParams,
    nodes,
  };
}
