import type { PaletteName } from "./color.js";
import { parseExpression } from "./expression.js";
import type { SceneNode as FrameNode, Vec3 } from "./frame.js";
import { IR_LIMITS } from "./limits.js";
import type { SceneNode } from "./schema.js";
import {
  frameBase,
  paramVars,
  transformPoint3,
  type ParamDefaults,
  type ParamValues,
} from "./adapt-shared.js";

/**
 * Expression sampling for surface3d/curve3d. Non-finite surface samples
 * become null holes; non-finite curve samples are dropped (the tube
 * bridges the gap, as plot does). Unparseable expressions skip the node.
 * Pure function of (node, params): same input, same frame.
 */

export function sampleSurface(
  node: Extract<SceneNode, { kind: "surface3d" }>,
  params: ParamValues,
  defaults: ParamDefaults,
  palette: PaletteName,
): FrameNode | undefined {
  const parsed = parseExpression(node.expression);
  if (!parsed.ok) return undefined;
  const vars = paramVars(params, defaults);
  const [columns, rows] = node.resolution ?? [
    IR_LIMITS.surfaceResolutionDefault,
    IR_LIMITS.surfaceResolutionDefault,
  ];
  const points: (Vec3 | null)[] = [];
  const values: (number | null)[] = [];
  let min = Infinity;
  let max = -Infinity;
  for (let row = 0; row < rows; row += 1) {
    const y = node.yRange[0] + ((node.yRange[1] - node.yRange[0]) * row) / (rows - 1);
    for (let col = 0; col < columns; col += 1) {
      const x = node.xRange[0] + ((node.xRange[1] - node.xRange[0]) * col) / (columns - 1);
      vars["x"] = x;
      vars["y"] = y;
      const z = parsed.evaluate(vars);
      if (!Number.isFinite(z)) {
        points.push(null);
        values.push(null);
        continue;
      }
      const point = transformPoint3(node, [x, y, z]);
      points.push(point);
      values.push(point[2]);
      min = Math.min(min, point[2]);
      max = Math.max(max, point[2]);
    }
  }
  if (min === Infinity) return undefined;
  return {
    ...frameBase(node, palette),
    kind: "surface3d",
    points,
    columns,
    rows,
    values,
    valueRange: [min, max],
    colormap: node.colormap ?? palette,
    ...(node.wireframe !== undefined ? { wireframe: node.wireframe } : {}),
  };
}

export function sampleCurve(
  node: Extract<SceneNode, { kind: "curve3d" }>,
  params: ParamValues,
  defaults: ParamDefaults,
  palette: PaletteName,
): FrameNode | undefined {
  const parsed = [node.xExpression, node.yExpression, node.zExpression].map(parseExpression);
  if (parsed.some((p) => !p.ok)) return undefined;
  const vars = paramVars(params, defaults);
  const count = Math.min(
    IR_LIMITS.curveSamplesMax,
    Math.max(2, node.samples ?? IR_LIMITS.curveSamplesDefault),
  );
  const points: Vec3[] = [];
  for (let i = 0; i < count; i += 1) {
    const t =
      node.parameterRange[0] +
      ((node.parameterRange[1] - node.parameterRange[0]) * i) / (count - 1);
    vars["t"] = t;
    const coords = parsed.map((p) => (p.ok ? p.evaluate(vars) : Number.NaN));
    const [x, y, z] = coords;
    if (x !== undefined && y !== undefined && z !== undefined && coords.every(Number.isFinite)) {
      points.push(transformPoint3(node, [x, y, z]));
    }
  }
  if (points.length < 2) return undefined;
  return { ...frameBase(node, palette), kind: "curve3d", points };
}
