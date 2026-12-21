import { z } from "zod";
import { IR_LIMITS } from "./limits.js";
import { nodeBase, paletteSchema, rangeSchema, vec3Schema } from "./schema-base.js";

/**
 * Wave-4 3D authoring nodes + camera. Coordinates are math convention:
 * x right, y depth, z up (surface is z = f(x, y)); the renderer owns the
 * map into Three.js y-up space. Every field beyond the kind's essence is
 * optional with no zod default, so absence stays absent in the hash and
 * defaults live in one place (adapter + IR_LIMITS). See docs/3D-COLOR.md.
 */

/** Orbit camera baked into the scene; export renders exactly this view. */
export const camera3dSchema = z.strictObject({
  /** Degrees around +z from the +x axis, toward +y. */
  azimuthDeg: z.number().finite(),
  /** Degrees above the xy-plane, -90 (below) .. 90 (top-down). */
  elevationDeg: z.number().min(-90).max(90).finite(),
  /** Distance from target, world units. */
  distance: z.number().positive().finite(),
  target: vec3Schema.optional(),
});
export type Camera3d = z.infer<typeof camera3dSchema>;

const expressionSchema = z.string().min(1).max(2000);
const labelSchema = z.string().max(200).optional();

export const axes3dNodeSchema = z.strictObject({
  ...nodeBase,
  kind: z.literal("axes3d"),
  xRange: rangeSchema,
  yRange: rangeSchema,
  zRange: rangeSchema,
  xLabel: labelSchema,
  yLabel: labelSchema,
  zLabel: labelSchema,
  /** Floor grid in the z = zRange[0] plane; absent means on. */
  grid: z.boolean().optional(),
});

export const surface3dNodeSchema = z.strictObject({
  ...nodeBase,
  kind: z.literal("surface3d"),
  /** z = f(x, y); identifiers: x, y and declared parameters. */
  expression: expressionSchema,
  xRange: rangeSchema,
  yRange: rangeSchema,
  /** Grid vertices per axis [nx, ny]; absent = IR_LIMITS default. */
  resolution: z
    .tuple([
      z.number().int().min(2).max(IR_LIMITS.surfaceResolutionMax),
      z.number().int().min(2).max(IR_LIMITS.surfaceResolutionMax),
    ])
    .optional(),
  /** Height gradient map; absent = the scene palette's ramp. */
  colormap: paletteSchema.optional(),
  wireframe: z.boolean().optional(),
});

export const points3dNodeSchema = z.strictObject({
  ...nodeBase,
  kind: z.literal("points3d"),
  points: z.array(vec3Schema).min(1).max(IR_LIMITS.points3dMax),
  /** Per-point scalar for colormap coloring; length must match points. */
  values: z.array(z.number().finite()).max(IR_LIMITS.points3dMax).optional(),
  colormap: paletteSchema.optional(),
  /** Point size in world units (attenuated); absent = renderer default. */
  size: z.number().positive().finite().optional(),
});

export const line3dNodeSchema = z.strictObject({
  ...nodeBase,
  kind: z.literal("line3d"),
  points: z.array(vec3Schema).min(2).max(IR_LIMITS.line3dPointsMax),
});

export const vector3dNodeSchema = z.strictObject({
  ...nodeBase,
  kind: z.literal("vector3d"),
  from: vec3Schema.default([0, 0, 0]),
  to: vec3Schema,
  label: labelSchema,
});

export const curve3dNodeSchema = z.strictObject({
  ...nodeBase,
  kind: z.literal("curve3d"),
  /** Parametric point (x(t), y(t), z(t)); identifiers: t and parameters.
   *  t is the curve parameter, not timeline time. */
  xExpression: expressionSchema,
  yExpression: expressionSchema,
  zExpression: expressionSchema,
  parameterRange: rangeSchema,
  samples: z.number().int().min(2).max(IR_LIMITS.curveSamplesMax).optional(),
});

export const solid3dNodeSchema = z.strictObject({
  ...nodeBase,
  kind: z.literal("solid3d"),
  shape: z.enum(["sphere", "box", "cone", "cylinder"]),
  center: vec3Schema.default([0, 0, 0]),
  /** sphere/cone/cylinder radius; absent = 1. */
  radius: z.number().positive().finite().optional(),
  /** cone/cylinder height along z; absent = 2. */
  height: z.number().positive().finite().optional(),
  /** box dimensions [dx, dy, dz]; absent = [1, 1, 1]. */
  dimensions: vec3Schema.optional(),
  wireframe: z.boolean().optional(),
});

/** Tuple so schema.ts can spread it into the discriminated union. */
export const node3dSchemas = [
  axes3dNodeSchema,
  surface3dNodeSchema,
  points3dNodeSchema,
  line3dNodeSchema,
  vector3dNodeSchema,
  curve3dNodeSchema,
  solid3dNodeSchema,
] as const;
