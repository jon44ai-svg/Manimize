import { adaptNode3d } from "./adapt-node3d.js";
import {
  frameBase,
  paramVars,
  resolveNumericValue,
  transformPoint2,
  type ParamDefaults,
  type ParamValues,
} from "./adapt-shared.js";
import { DEFAULT_PALETTE, type PaletteName } from "./color.js";
import { parseExpression } from "./expression.js";
import type { Bounds, SceneNode as FrameNode, Vec2 } from "./frame.js";
import type { SceneNode } from "./schema.js";

/**
 * Per-node authoring->frame conversion. Node transform position and
 * scale map local coordinates to world: world = position + scale*local
 * (rotation is not applied by the frame layer yet). Plot nodes are
 * sampled through the safe expression evaluator; a plot whose
 * expression fails to parse, or yields fewer than 2 finite points,
 * is skipped rather than rendered wrong. Wave-4 3D kinds delegate to
 * adapt-node3d.ts; node color resolves against the scene palette.
 */

/** Hard cap on sampled plot points, whatever the scene requests. */
export const MAX_PLOT_SAMPLES = 4096;

export { resolveNumericValue, type ParamDefaults, type ParamValues } from "./adapt-shared.js";

type PlotNode = Extract<SceneNode, { kind: "plot" }>;

function samplePlot(node: PlotNode, params: ParamValues, defaults: ParamDefaults): Vec2[] {
  const parsed = parseExpression(node.expression);
  if (!parsed.ok) return [];
  const vars = paramVars(params, defaults);
  const count = Math.min(MAX_PLOT_SAMPLES, Math.max(2, Math.floor(node.samples)));
  const [domainStart, domainEnd] = node.domain;
  const points: Vec2[] = [];
  for (let i = 0; i < count; i += 1) {
    const x =
      i === count - 1 ? domainEnd : domainStart + ((domainEnd - domainStart) * i) / (count - 1);
    vars["x"] = x;
    const y = parsed.evaluate(vars);
    // Non-finite samples (poles, domain errors) are dropped; the frame
    // polyline joins across the gap — see adapter limits.
    if (Number.isFinite(y)) points.push(transformPoint2(node, x, y));
  }
  return points;
}

export function adaptNode(
  node: SceneNode,
  params: ParamValues,
  defaults: ParamDefaults,
  palette: PaletteName = DEFAULT_PALETTE,
): FrameNode | undefined {
  const base = frameBase(node, palette);
  switch (node.kind) {
    case "axes3d":
    case "surface3d":
    case "points3d":
    case "line3d":
    case "vector3d":
    case "curve3d":
    case "solid3d":
      return adaptNode3d(node, params, defaults, palette);
    case "group":
      // Flat frame IR: groups are authoring structure only; children are
      // already top-level nodes in the scene list.
      return undefined;
    case "plot": {
      const points = samplePlot(node, params, defaults);
      if (points.length < 2) return undefined;
      return { ...base, kind: "plot", points };
    }
    case "axes": {
      const [x0, y0] = transformPoint2(node, node.xRange[0], node.yRange[0]);
      const [x1, y1] = transformPoint2(node, node.xRange[1], node.yRange[1]);
      const bounds: Bounds = {
        xMin: Math.min(x0, x1),
        xMax: Math.max(x0, x1),
        yMin: Math.min(y0, y1),
        yMax: Math.max(y0, y1),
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
        center: transformPoint2(node, node.center[0], node.center[1]),
        // Frame circles have one radius; x-scale stands in for both axes.
        radius: Math.max(
          0.001,
          resolveNumericValue(node.radius, params, defaults) * Math.abs(node.transform.scale[0]),
        ),
      };
    case "line":
      return {
        ...base,
        kind: "plot",
        points: node.points.map((p) => transformPoint2(node, p[0], p[1])),
      };
    case "vector":
      return {
        ...base,
        kind: "vector",
        from: transformPoint2(node, node.from[0], node.from[1]),
        to: transformPoint2(node, node.to[0], node.to[1]),
        ...(node.label !== undefined ? { label: node.label } : {}),
      };
    case "text":
      return {
        ...base,
        style: { ...base.style, fontSize: resolveNumericValue(node.fontSize, params, defaults) },
        kind: "text",
        at: transformPoint2(node, 0, 0),
        text: node.content,
      };
    case "tex":
      return {
        ...base,
        style: { ...base.style, fontSize: resolveNumericValue(node.fontSize, params, defaults) },
        kind: "tex",
        at: transformPoint2(node, 0, 0),
        tex: node.latex,
      };
  }
}
