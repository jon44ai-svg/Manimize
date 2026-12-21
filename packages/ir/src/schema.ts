import { z } from "zod";
import { camera3dSchema, node3dSchemas } from "./schema-3d.js";
import {
  SCENE_IR_VERSION,
  idSchema,
  nodeBase,
  numericValueSchema,
  paletteSchema,
  parameterSchema,
  rangeSchema,
  timelineSchema,
  vec3Schema,
} from "./schema-base.js";

/**
 * Scene IR v1 — the artifact. Primitives live in schema-base.ts, wave-4
 * 3D nodes in schema-3d.ts; this file owns the 2D nodes, the node union
 * and the scene. Re-exports keep every historical "./schema.js" import
 * working unchanged.
 */

export {
  SCENE_IR_VERSION,
  TEMPO_DEFAULT,
  TEMPO_MAX,
  TEMPO_MIN,
  colorSchema,
  easingSchema,
  idSchema,
  keyframeSchema,
  numericValueSchema,
  paletteSchema,
  parameterSchema,
  rangeSchema,
  styleSchema,
  timelineSchema,
  trackSchema,
  transformSchema,
  vec3Schema,
  type Easing,
  type Keyframe,
  type NumericValue,
  type Parameter,
  type Range,
  type Style,
  type Timeline,
  type Track,
  type Transform,
  type Vec3,
} from "./schema-base.js";
export {
  axes3dNodeSchema,
  camera3dSchema,
  curve3dNodeSchema,
  line3dNodeSchema,
  points3dNodeSchema,
  solid3dNodeSchema,
  surface3dNodeSchema,
  vector3dNodeSchema,
  type Camera3d,
} from "./schema-3d.js";

export const nodeSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...nodeBase,
    kind: z.literal("group"),
    childIds: z.array(idSchema).default([]),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("axes"),
    xRange: rangeSchema,
    yRange: rangeSchema,
    zRange: rangeSchema.optional(),
    xLabel: z.string().max(200).optional(),
    yLabel: z.string().max(200).optional(),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("plot"),
    /** Expression in x (and declared params), evaluated by a safe evaluator — never eval(). */
    expression: z.string().min(1).max(2000),
    domain: rangeSchema,
    samples: z.number().int().min(2).max(100_000).default(256),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("vector"),
    from: vec3Schema.default([0, 0, 0]),
    to: vec3Schema,
    label: z.string().max(200).optional(),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("circle"),
    center: vec3Schema.default([0, 0, 0]),
    radius: numericValueSchema,
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("line"),
    points: z.array(vec3Schema).min(2),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("text"),
    content: z.string().max(10_000),
    fontSize: numericValueSchema.default(0.5),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("tex"),
    latex: z.string().min(1).max(10_000),
    fontSize: numericValueSchema.default(0.5),
  }),
  ...node3dSchemas,
]);
export type SceneNode = z.infer<typeof nodeSchema>;
export type NodeKind = SceneNode["kind"];

export const sceneSchema = z.strictObject({
  version: z.literal(SCENE_IR_VERSION),
  id: idSchema,
  title: z.string().min(1).max(300),
  seed: z.number().int().nonnegative().default(0),
  fps: z.number().int().min(1).max(240).default(60),
  size: z.strictObject({
    width: z.number().int().positive().max(16384),
    height: z.number().int().positive().max(16384),
  }),
  background: z.string().max(64).default("#000000"),
  /** Named palette (color.ts). No default: absent = "default" palette,
   *  and pre-wave-4 scenes keep their exact hash. */
  palette: paletteSchema.optional(),
  /** Baked 3D camera; absent = renderer default orbit. */
  camera3d: camera3dSchema.optional(),
  parameters: z.array(parameterSchema).default([]),
  timeline: timelineSchema,
  nodes: z.array(nodeSchema).default([]),
});
export type Scene = z.infer<typeof sceneSchema>;

/** Input shape before defaults are applied (what LLM/templates may emit). */
export type SceneInput = z.input<typeof sceneSchema>;
