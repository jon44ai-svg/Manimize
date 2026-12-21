import { sampleCurve, sampleSurface } from "./adapt-sample3d.js";
import {
  frameBase,
  transformPoint3,
  transformRange,
  type ParamDefaults,
  type ParamValues,
} from "./adapt-shared.js";
import type { PaletteName } from "./color.js";
import type { SceneNode as FrameNode } from "./frame.js";
import type { SceneNode } from "./schema.js";

/**
 * Wave-4 3D authoring→frame conversion. Expression sampling lives in
 * adapt-sample3d.ts; everything else is coordinate/color mapping.
 */

type Node3d = Extract<
  SceneNode,
  { kind: "axes3d" | "surface3d" | "points3d" | "line3d" | "vector3d" | "curve3d" | "solid3d" }
>;

export function adaptNode3d(
  node: Node3d,
  params: ParamValues,
  defaults: ParamDefaults,
  palette: PaletteName,
): FrameNode | undefined {
  const base = frameBase(node, palette);
  switch (node.kind) {
    case "axes3d":
      return {
        ...base,
        kind: "axes3d",
        layer: "static",
        xRange: transformRange(node, 0, node.xRange),
        yRange: transformRange(node, 1, node.yRange),
        zRange: transformRange(node, 2, node.zRange),
        ...(node.xLabel !== undefined ? { xLabel: node.xLabel } : {}),
        ...(node.yLabel !== undefined ? { yLabel: node.yLabel } : {}),
        ...(node.zLabel !== undefined ? { zLabel: node.zLabel } : {}),
        ...(node.grid !== undefined ? { grid: node.grid } : {}),
      };
    case "surface3d":
      return sampleSurface(node, params, defaults, palette);
    case "points3d": {
      const items = node.points.map((point, i) => {
        const value = node.values?.[i];
        return {
          at: transformPoint3(node, point),
          ...(value !== undefined ? { value } : {}),
        };
      });
      const values = node.values ?? [];
      return {
        ...base,
        kind: "points3d",
        items,
        ...(node.radius !== undefined ? { radius: node.radius } : {}),
        ...(node.colormap !== undefined || values.length > 0
          ? { colormap: node.colormap ?? palette }
          : {}),
        ...(values.length > 0
          ? { valueRange: [Math.min(...values), Math.max(...values)] as const }
          : {}),
      };
    }
    case "line3d":
      return {
        ...base,
        kind: "line3d",
        points: node.points.map((point) => transformPoint3(node, point)),
      };
    case "vector3d":
      return {
        ...base,
        kind: "vector3d",
        from: transformPoint3(node, node.from),
        to: transformPoint3(node, node.to),
        ...(node.label !== undefined ? { label: node.label } : {}),
      };
    case "curve3d":
      return sampleCurve(node, params, defaults, palette);
    case "solid3d": {
      const scale = node.transform.scale;
      const dims =
        node.size === undefined
          ? undefined
          : typeof node.size === "number"
            ? ([node.size, node.size, node.size] as const)
            : node.size;
      return {
        ...base,
        kind: "solid3d",
        shape: node.shape,
        center: transformPoint3(node, node.center),
        radius:
          (node.radius ?? (typeof node.size === "number" ? node.size : 1)) * Math.abs(scale[0]),
        height: (node.height ?? 2) * Math.abs(scale[2]),
        ...(dims !== undefined
          ? {
              size: [
                dims[0] * Math.abs(scale[0]),
                dims[1] * Math.abs(scale[1]),
                dims[2] * Math.abs(scale[2]),
              ] as const,
            }
          : {}),
        ...(node.wireframe !== undefined ? { wireframe: node.wireframe } : {}),
      };
    }
  }
}
