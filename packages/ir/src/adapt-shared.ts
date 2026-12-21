import { resolveColor, type PaletteName } from "./color.js";
import type { Style as FrameStyle, Vec2, Vec3 } from "./frame.js";
import type { NumericValue, SceneNode, Style } from "./schema.js";

/** Shared authoring→frame helpers for adapt-node.ts and adapt-node3d.ts. */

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

/** Expression variables: declared defaults overlaid with slider values. */
export function paramVars(params: ParamValues, defaults: ParamDefaults): Record<string, number> {
  const vars: Record<string, number> = {};
  for (const [id, value] of defaults) vars[id] = value;
  for (const [id, value] of Object.entries(params)) {
    if (Number.isFinite(value)) vars[id] = value;
  }
  return vars;
}

/**
 * Frame style from authoring style + node color. Explicit stroke/fill
 * win per channel; the resolved node color fills whichever is absent,
 * so `color` alone colors both stroke and fill.
 */
export function frameStyle(style: Style, colorHex: string | undefined): FrameStyle {
  const out: { -readonly [K in keyof FrameStyle]: FrameStyle[K] } = { opacity: style.opacity };
  const stroke = style.stroke ?? colorHex;
  const fill = style.fill ?? colorHex;
  if (stroke !== undefined) out.stroke = stroke;
  if (fill !== undefined) out.fill = fill;
  if (style.lineWidth !== undefined) out.width = style.lineWidth;
  return out;
}

/** Common frame-node fields: id, style, visibility, resolved color. */
export function frameBase(
  node: SceneNode,
  palette: PaletteName,
): { id: string; style: FrameStyle; visible: boolean; color?: string } {
  const colorHex = node.color === undefined ? undefined : resolveColor(node.color, palette);
  return {
    id: node.id,
    style: frameStyle(node.style, colorHex),
    visible: node.visible,
    ...(colorHex !== undefined ? { color: colorHex } : {}),
  };
}

/** world = position + scale * local (rotation not applied, as in 2D). */
export function transformPoint2(node: SceneNode, x: number, y: number): Vec2 {
  return [
    node.transform.position[0] + node.transform.scale[0] * x,
    node.transform.position[1] + node.transform.scale[1] * y,
  ];
}

export function transformPoint3(node: SceneNode, point: readonly [number, number, number]): Vec3 {
  return [
    node.transform.position[0] + node.transform.scale[0] * point[0],
    node.transform.position[1] + node.transform.scale[1] * point[1],
    node.transform.position[2] + node.transform.scale[2] * point[2],
  ];
}

/** Transform an interval on one axis, re-ordered for negative scale. */
export function transformRange(
  node: SceneNode,
  axis: 0 | 1 | 2,
  range: readonly [number, number],
): readonly [number, number] {
  const a = node.transform.position[axis] + node.transform.scale[axis] * range[0];
  const b = node.transform.position[axis] + node.transform.scale[axis] * range[1];
  return a <= b ? [a, b] : [b, a];
}
