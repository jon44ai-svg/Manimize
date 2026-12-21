import { z } from "zod";
import { frameNode3dSchemas } from "./frame-schema-3d.js";
import {
  frameAlign,
  frameBounds,
  frameCamera3d,
  frameNodeBase,
  framePalette,
  frameVec2,
} from "./frame-zod.js";

/** Zod validator for frame IR (LLM / file input). Types live in frame.ts. */

const base = frameNodeBase;
const vec2 = frameVec2;
const bounds = frameBounds;
const align = frameAlign;

export const frameNodeSchema = z.discriminatedUnion("kind", [
  z.object({
    ...base,
    kind: z.literal("axes"),
    bounds,
    xLabel: z.string().optional(),
    yLabel: z.string().optional(),
    grid: z.boolean().optional(),
    tickStep: z.number().positive().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("plot"),
    points: z.array(vec2),
    fillToZero: z.boolean().optional(),
  }),
  z.object({ ...base, kind: z.literal("line"), from: vec2, to: vec2 }),
  z.object({
    ...base,
    kind: z.literal("vector"),
    from: vec2,
    to: vec2,
    label: z.string().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("point"),
    at: vec2,
    radius: z.number().positive().optional(),
    label: z.string().optional(),
  }),
  z.object({ ...base, kind: z.literal("circle"), center: vec2, radius: z.number().positive() }),
  z.object({
    ...base,
    kind: z.literal("particles"),
    items: z.array(
      z.object({
        at: vec2,
        radius: z.number().positive().optional(),
        color: z.string().optional(),
        opacity: z.number().min(0).max(1).optional(),
      }),
    ),
  }),
  z.object({
    ...base,
    kind: z.literal("bars"),
    bounds,
    items: z.array(
      z.object({
        value: z.number(),
        label: z.string().optional(),
        color: z.string().optional(),
        highlighted: z.boolean().optional(),
      }),
    ),
    valueLabels: z.boolean().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("rect"),
    at: vec2,
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  z.object({ ...base, kind: z.literal("text"), at: vec2, text: z.string(), align }),
  z.object({ ...base, kind: z.literal("tex"), at: vec2, tex: z.string(), align }),
  ...frameNode3dSchemas,
]);

export const paramDefSchema = z
  .object({
    key: z.string().min(1),
    label: z.string().min(1),
    min: z.number(),
    max: z.number(),
    step: z.number().positive(),
    default: z.number(),
    unit: z.string().optional(),
    tex: z.string().optional(),
  })
  .refine(
    (p) => p.max > p.min && p.default >= p.min && p.default <= p.max,
    "param default must lie within [min, max]",
  );

export const frameSceneSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  title: z.string(),
  background: z.string().optional(),
  palette: framePalette.optional(),
  camera3d: frameCamera3d.optional(),
  bounds,
  timeline: z.object({
    duration: z.number().positive(),
    loop: z.boolean().optional(),
    fps: z.number().positive().optional(),
  }),
  params: z.array(paramDefSchema).optional(),
  nodes: z.array(frameNodeSchema),
});
