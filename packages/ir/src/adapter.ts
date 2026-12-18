import type {
  Bounds,
  ParamDef,
  SceneIR,
  SceneNode as FrameNode,
  Style as FrameStyle,
  Vec2,
} from "./frame.js";
import type { NumericValue, Scene, SceneNode, Style } from "./schema.js";

/**
 * Authoring IR -> Frame IR adapter (the seam between the two IR layers).
 *
 * `Scene` (schema.ts) is the saved/shared artifact: declared parameters,
 * timeline tracks, plot *expressions*. `SceneIR` (frame.ts) is one sampled
 * frame of concrete geometry that renderers draw. Templates produce frame
 * IR directly from (params, t); this adapter does the same for an authoring
 * scene so LLM-emitted scenes render through the identical port.
 *
 * M1 scope: axes / circle / line / vector / text / tex nodes, parameter
 * references resolved against `params` (falling back to declared defaults),
 * node transform position applied as an xy offset. Not yet sampled:
 * `plot` expressions (needs the safe expression evaluator, M2 — the node is
 * skipped, never eval'd) and timeline tracks (keyframe interpolation lands
 * with the editor; `t` is carried into the frame timeline only).
 */

function resolveValue(
  value: NumericValue,
  params: Readonly<Record<string, number>>,
  defaults: ReadonlyMap<string, number>,
): number {
  if (typeof value === "number") return value;
  return params[value.param] ?? defaults.get(value.param) ?? 0;
}

function frameStyle(style: Style): FrameStyle {
  const out: { -readonly [K in keyof FrameStyle]: FrameStyle[K] } = {
    opacity: style.opacity,
  };
  if (style.stroke !== undefined) out.stroke = style.stroke;
  if (style.fill !== undefined) out.fill = style.fill;
  if (style.lineWidth !== undefined) out.width = style.lineWidth;
  return out;
}

function offset(node: SceneNode, x: number, y: number): Vec2 {
  return [x + node.transform.position[0], y + node.transform.position[1]];
}

function adaptNode(
  node: SceneNode,
  params: Readonly<Record<string, number>>,
  defaults: ReadonlyMap<string, number>,
): FrameNode | undefined {
  const base = {
    id: node.id,
    style: frameStyle(node.style),
    visible: node.visible,
  };
  switch (node.kind) {
    case "group":
      // Flat frame IR: groups are authoring structure only; children are
      // already top-level nodes in the scene list.
      return undefined;
    case "plot":
      // Expression sampling is M2 (safe evaluator). Skip rather than eval.
      return undefined;
    case "axes": {
      const bounds: Bounds = {
        xMin: node.xRange[0],
        xMax: node.xRange[1],
        yMin: node.yRange[0],
        yMax: node.yRange[1],
      };
      return {
        ...base,
        kind: "axes",
        layer: "static",
        bounds,
        ...(node.xLabel !== undefined ? { xLabel: node.xLabel } : {}),
        ...(node.yLabel !== undefined ? { yLabel: node.yLabel } : {}),
      };
    }
    case "circle":
      return {
        ...base,
        kind: "circle",
        center: offset(node, node.center[0], node.center[1]),
        radius: Math.max(0.001, resolveValue(node.radius, params, defaults)),
      };
    case "line":
      return {
        ...base,
        kind: "plot",
        points: node.points.map((p) => offset(node, p[0], p[1])),
      };
    case "vector":
      return {
        ...base,
        kind: "vector",
        from: offset(node, node.from[0], node.from[1]),
        to: offset(node, node.to[0], node.to[1]),
        ...(node.label !== undefined ? { label: node.label } : {}),
      };
    case "text":
      return { ...base, kind: "text", at: offset(node, 0, 0), text: node.content };
    case "tex":
      return { ...base, kind: "tex", at: offset(node, 0, 0), tex: node.latex };
  }
}

/** Sample an authoring scene into one renderable frame. */
export function sceneToFrame(
  scene: Scene,
  params: Readonly<Record<string, number>> = {},
): SceneIR {
  const defaults = new Map(scene.parameters.map((p) => [p.id, p.default]));
  const nodes: FrameNode[] = [];
  let bounds: Bounds | undefined;
  for (const node of scene.nodes) {
    const adapted = adaptNode(node, params, defaults);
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
    timeline: { duration: scene.timeline.duration, loop: true, fps: scene.fps },
    params: frameParams,
    nodes,
  };
}
