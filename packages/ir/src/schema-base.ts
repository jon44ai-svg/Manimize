import { z } from "zod";
import { COLOR_TOKENS, PALETTE_NAMES } from "./color.js";

/**
 * Scene IR v1 primitives shared by the 2D nodes (schema.ts) and the 3D
 * nodes (schema-3d.ts). A scene is plain versioned JSON: reproducible
 * from IR + renderer version + seed + pinned fonts. Everything (LLM
 * output, templates, patches, export) speaks this schema; renderers are
 * adapters. Version stays 1: wave-4 fields are additive and optional
 * with NO zod defaults where absence must stay absent (hash stability).
 */

export const SCENE_IR_VERSION = 1 as const;

export const idSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "id must be alphanumeric, dot, dash or underscore");

export const vec3Schema = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
export type Vec3 = z.infer<typeof vec3Schema>;

/** Closed interval [min, max]; ordering is a semantic check. */
export const rangeSchema = z.tuple([z.number().finite(), z.number().finite()]);
export type Range = z.infer<typeof rangeSchema>;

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

/** Named scene palette; also the colormap namespace (see color.ts). */
export const paletteSchema = z.enum(PALETTE_NAMES);

/** Per-node color: palette token or #rgb/#rrggbb literal. Optional with
 *  no default, so pre-wave-4 scenes parse and hash identically. */
export const colorSchema = z.union([
  z.enum(COLOR_TOKENS),
  z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "color must be a token or #rgb/#rrggbb"),
]);

export const nodeBase = {
  id: idSchema,
  name: z.string().max(200).optional(),
  transform: transformSchema.prefault({}),
  style: styleSchema.prefault({}),
  visible: z.boolean().default(true),
  color: colorSchema.optional(),
};
