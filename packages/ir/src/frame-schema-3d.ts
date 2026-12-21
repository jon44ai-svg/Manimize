import { z } from "zod";
import { IR_LIMITS } from "./limits.js";
import { frameMat3, frameNodeBase, framePalette, frameRange, frameVec3 } from "./frame-zod.js";

/**
 * Frame 3D node schemas with the same resource caps as authoring IR, so
 * untrusted frame JSON cannot ask the renderer for unbounded geometry.
 * Legacy grid3d/cube3d keep their original shapes.
 */

const base = frameNodeBase;

export const frameNode3dSchemas = [
  z.object({
    ...base,
    kind: z.literal("grid3d"),
    size: z.number().positive().optional(),
    divisions: z.number().int().positive().max(256).optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("cube3d"),
    matrix: frameMat3,
    progress: z.number().min(0).max(1).optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("axes3d"),
    xRange: frameRange,
    yRange: frameRange,
    zRange: frameRange,
    xLabel: z.string().optional(),
    yLabel: z.string().optional(),
    zLabel: z.string().optional(),
    grid: z.boolean().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("surface3d"),
    points: z.array(frameVec3.nullable()).max(IR_LIMITS.surfaceVerticesMax),
    columns: z.number().int().min(2).max(IR_LIMITS.surfaceResolutionMax),
    rows: z.number().int().min(2).max(IR_LIMITS.surfaceResolutionMax),
    values: z.array(z.number().finite().nullable()).max(IR_LIMITS.surfaceVerticesMax),
    valueRange: frameRange,
    colormap: framePalette.optional(),
    wireframe: z.boolean().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("points3d"),
    items: z
      .array(
        z.object({
          at: frameVec3,
          color: z.string().optional(),
          size: z.number().positive().optional(),
          value: z.number().finite().optional(),
        }),
      )
      .max(IR_LIMITS.points3dMax),
    size: z.number().positive().optional(),
    colormap: framePalette.optional(),
    valueRange: frameRange.optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("line3d"),
    points: z.array(frameVec3).min(2).max(IR_LIMITS.line3dPointsMax),
  }),
  z.object({
    ...base,
    kind: z.literal("vector3d"),
    from: frameVec3,
    to: frameVec3,
    label: z.string().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("curve3d"),
    points: z.array(frameVec3).min(2).max(IR_LIMITS.curveSamplesMax),
  }),
  z.object({
    ...base,
    kind: z.literal("solid3d"),
    shape: z.enum(["sphere", "box", "cone", "cylinder"]),
    center: frameVec3,
    radius: z.number().positive().optional(),
    height: z.number().positive().optional(),
    dimensions: frameVec3.optional(),
    wireframe: z.boolean().optional(),
  }),
] as const;
