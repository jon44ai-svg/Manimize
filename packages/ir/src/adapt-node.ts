import { parseExpression } from "./expression.js";
import type { Bounds, SceneNode as FrameNode, Style as FrameStyle, Vec2 } from "./frame.js";
import type { NumericValue, SceneNode, Style } from "./schema.js";

/**
 * Per-node authoring->frame conversion. Node transform position and
 * scale map local coordinates to world: world = position + scale*local
 * (rotation is not applied by the 2D frame layer yet). Plot nodes are
 * sampled through the safe expression evaluator; a plot whose
 * expression fails to parse, or yields fewer than 2 finite points,
 * is skipped rather than rendered wrong.
 */

/** Hard cap on sampled plot points, whatever the scene requests. */
export const MAX_PLOT_SAMPLES = 4096;

export type ParamValues = Readonly<Record<string, number>>;
export type ParamDefaults = ReadonlyMap<string, number>;

export function resolveNumericValue(
  value: NumericValue,
  params: ParamValues,
  defaults: ParamDefaults,
): number {
  if (typeof value === "number") return value;
  return params[value.param] ?? defaults.get(value.param) ?? 0;
}

function frameStyle(style: Style): FrameStyle {
  const out: { -readonly [K in keyof FrameStyle]: FrameStyle[K] } = { opacity: style.opacity };
  if (style.stroke !== undefined) out.stroke = style.stroke;
  if (style.fill !== undefined) out.fill = style.fill;
  if (style.lineWidth !== undefined) out.width = style.lineWidth;
  return out;
}

function transformPoint(node: SceneNode, x: number, y: number): Vec2 {
  return [
    node.transform.position[0] + node.transform.scale[0] * x,
    node.transform.position[1] + node.transform.scale[1] * y,
  ];
}

type PlotNode = Extract<SceneNode, { kind: "plot" }>;

function samplePlot(node: PlotNode, params: ParamValues, defaults: ParamDefaults): Vec2[] {
  const parsed = parseExpression(node.expression);
  if (!parsed.ok) return [];
  const vars: Record<string, number> = {};
  for (const [id, value] of defaults) vars[id] = value;
  for (const [id, value] of Object.entries(params)) {
    if (Number.isFinite(value)) vars[id] = value;
  }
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
    if (Number.isFinite(y)) points.push(transformPoint(node, x, y));
  }
  return points;
}

export function adaptNode(
  node: SceneNode,
  params: ParamValues,
  defaults: ParamDefaults,
): FrameNode | undefined {
  const base = { id: node.id, style: frameStyle(node.style), visible: node.visible };
  switch (node.kind) {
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
      const [x0, y0] = transformPoint(node, node.xRange[0], node.yRange[0]);
      const [x1, y1] = transformPoint(node, node.xRange[1], node.yRange[1]);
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
        center: transformPoint(node, node.center[0], node.center[1]),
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
        points: node.points.map((p) => transformPoint(node, p[0], p[1])),
      };
    case "vector":
      return {
        ...base,
        kind: "vector",
        from: transformPoint(node, node.from[0], node.from[1]),
        to: transformPoint(node, node.to[0], node.to[1]),
        ...(node.label !== undefined ? { label: node.label } : {}),
      };
    case "text":
      return {
        ...base,
        style: { ...base.style, fontSize: resolveNumericValue(node.fontSize, params, defaults) },
        kind: "text",
        at: transformPoint(node, 0, 0),
        text: node.content,
      };
    case "tex":
      return {
        ...base,
        style: { ...base.style, fontSize: resolveNumericValue(node.fontSize, params, defaults) },
        kind: "tex",
        at: transformPoint(node, 0, 0),
        tex: node.latex,
      };
  }
}
