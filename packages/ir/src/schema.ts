import { z } from "zod";

/**
 * Scene IR v1 — the artifact. A scene is plain versioned JSON: reproducible
 * from IR + renderer version + seed + pinned fonts. Everything (LLM output,
 * templates, patches, export) speaks this schema; renderers are adapters.
 */

export const SCENE_IR_VERSION = 1 as const;

export const idSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "id must be alphanumeric, dot, dash or underscore");

export const vec3Schema = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
export type Vec3 = z.infer<typeof vec3Schema>;

/** A numeric slot: literal, or a reference to a declared parameter (slider). */
export const numericValueSchema = z.union([
  z.number().finite(),
  z.strictObject({ param: idSchema }),
]);
export type NumericValue = z.infer<typeof numericValueSchema>;

/** LLM-declared parameter, rendered as a slider in interactive preview. */
export const parameterSchema = z.strictObject({
  id: idSchema,
  label: z.string().min(1).max(200),
  kind: z.literal("number"),
  min: z.number().finite(),
  max: z.number().finite(),
  step: z.number().positive().finite().optional(),
  default: z.number().finite(),
  unit: z.string().max(32).optional(),
});
export type Parameter = z.infer<typeof parameterSchema>;

export const easingSchema = z.enum([
  "linear",
  "easeIn",
  "easeOut",
  "easeInOut",
  "smoothstep",
  "step",
]);
export type Easing = z.infer<typeof easingSchema>;

export const keyframeSchema = z.strictObject({
  /** Seconds from timeline start. */
  time: z.number().nonnegative().finite(),
  value: numericValueSchema,
  easing: easingSchema.default("easeInOut"),
});
export type Keyframe = z.infer<typeof keyframeSchema>;

/** Animates one property of one node (e.g. "opacity", "transform.position.x"). */
export const trackSchema = z.strictObject({
  id: idSchema,
  targetId: idSchema,
  property: z.string().min(1).max(128),
  keyframes: z.array(keyframeSchema).min(1),
});
export type Track = z.infer<typeof trackSchema>;

/** Playback speed multiplier bounds (0.25x slow motion .. 2x fast). */
export const TEMPO_MIN = 0.25;
export const TEMPO_MAX = 2;
export const TEMPO_DEFAULT = 1;

export const timelineSchema = z.strictObject({
  /** Total duration in scene-time seconds (before tempo is applied). */
  duration: z.number().positive().finite(),
  /**
   * Playback speed multiplier: playback seconds = duration / tempo.
   * Optional with NO zod default on purpose: an absent tempo means 1 and
   * stays absent after parsing, so pre-tempo scenes, share links and
   * their hashes are byte-identical. Read it via timelineTempo().
   */
  tempo: z.number().min(TEMPO_MIN).max(TEMPO_MAX).finite().optional(),
  tracks: z.array(trackSchema).default([]),
});
export type Timeline = z.infer<typeof timelineSchema>;

export const transformSchema = z.strictObject({
  position: vec3Schema.default([0, 0, 0]),
  /** Euler angles in radians, XYZ order. */
  rotation: vec3Schema.default([0, 0, 0]),
  scale: vec3Schema.default([1, 1, 1]),
});
export type Transform = z.infer<typeof transformSchema>;

export const styleSchema = z.strictObject({
  stroke: z.string().max(64).optional(),
  fill: z.string().max(64).optional(),
  opacity: z.number().min(0).max(1).default(1),
  lineWidth: z.number().positive().finite().optional(),
});
export type Style = z.infer<typeof styleSchema>;

const nodeBase = {
  id: idSchema,
  name: z.string().max(200).optional(),
  transform: transformSchema.prefault({}),
  style: styleSchema.prefault({}),
  visible: z.boolean().default(true),
};

export const nodeSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...nodeBase,
    kind: z.literal("group"),
    childIds: z.array(idSchema).default([]),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("axes"),
    xRange: z.tuple([z.number().finite(), z.number().finite()]),
    yRange: z.tuple([z.number().finite(), z.number().finite()]),
    zRange: z.tuple([z.number().finite(), z.number().finite()]).optional(),
    xLabel: z.string().max(200).optional(),
    yLabel: z.string().max(200).optional(),
  }),
  z.strictObject({
    ...nodeBase,
    kind: z.literal("plot"),
    /** Expression in x (and declared params), evaluated by a safe evaluator — never eval(). */
    expression: z.string().min(1).max(2000),
    domain: z.tuple([z.number().finite(), z.number().finite()]),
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
  parameters: z.array(parameterSchema).default([]),
  timeline: timelineSchema,
  nodes: z.array(nodeSchema).default([]),
});
export type Scene = z.infer<typeof sceneSchema>;

/** Input shape before defaults are applied (what LLM/templates may emit). */
export type SceneInput = z.input<typeof sceneSchema>;
