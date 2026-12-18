import { z } from "zod";

/**
 * Frame IR v1 — the *sampled* layer of the canonical @manimize/ir package.
 *
 * Two layers, one package (see docs/DECISIONS.md 2026-12-18 integration):
 * - Authoring IR (./schema.ts, package root): `Scene` — the versioned,
 *   hashable artifact with declared parameters, timeline tracks and
 *   expressions. This is what the LLM emits and what gets saved/shared.
 * - Frame IR (this file, `@manimize/ir/frame`): `SceneIR` — one sampled
 *   frame: concrete geometry only, produced by templates as a pure
 *   (params, t) -> SceneIR function, or from an authoring Scene via
 *   `sceneToFrame` (./adapter.ts). Renderers consume only this layer.
 *
 * Design notes:
 * - The IR is the reproducible artifact: plain JSON, no functions, no class
 *   instances. Templates *sample* functions into `plot.points` etc. at
 *   scene-build time (params + t are inputs to the template, not the IR),
 *   so a renderer never evaluates user/LLM code.
 * - `layer: "static"` nodes are composited from a cached offscreen layer;
 *   everything else is redrawn per frame (see OPTIMIZATION.md §3–4).
 * - Coordinates are world units, y-up. Renderers own the world→screen map.
 * - This is intentionally a *subset* the authoring schema can absorb:
 *   node kinds are a discriminated union on `kind`, versioned by
 *   `SceneIR.version`. Add kinds, don't mutate existing ones.
 */

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
/** Row-major 3×3 matrix. */
export type Mat3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface Bounds {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

export interface Style {
  readonly stroke?: string;
  readonly fill?: string;
  /** Stroke width in screen px (not world units) so lines stay crisp. */
  readonly width?: number;
  readonly opacity?: number;
  readonly dash?: readonly number[];
  readonly fontSize?: number;
}

export type Layer = "static" | "dynamic";

interface NodeBase {
  readonly id: string;
  readonly layer?: Layer;
  readonly style?: Style;
  readonly visible?: boolean;
}

export interface AxesNode extends NodeBase {
  readonly kind: "axes";
  readonly bounds: Bounds;
  readonly xLabel?: string;
  readonly yLabel?: string;
  readonly grid?: boolean;
  readonly tickStep?: number;
}

export interface PlotNode extends NodeBase {
  readonly kind: "plot";
  readonly points: readonly Vec2[];
  /** Fill between the polyline and y=0 (integral area). */
  readonly fillToZero?: boolean;
}

export interface LineNode extends NodeBase {
  readonly kind: "line";
  readonly from: Vec2;
  readonly to: Vec2;
}

export interface VectorNode extends NodeBase {
  readonly kind: "vector";
  readonly from: Vec2;
  readonly to: Vec2;
  readonly label?: string;
}

export interface PointNode extends NodeBase {
  readonly kind: "point";
  readonly at: Vec2;
  readonly radius?: number;
  readonly label?: string;
}

export interface CircleNode extends NodeBase {
  readonly kind: "circle";
  readonly center: Vec2;
  readonly radius: number;
}

export interface Particle {
  readonly at: Vec2;
  readonly radius?: number;
  readonly color?: string;
  readonly opacity?: number;
}

export interface ParticlesNode extends NodeBase {
  readonly kind: "particles";
  readonly items: readonly Particle[];
}

export interface Bar {
  readonly value: number;
  readonly label?: string;
  readonly color?: string;
  readonly highlighted?: boolean;
}

export interface BarsNode extends NodeBase {
  readonly kind: "bars";
  /** Bars are laid out evenly across `bounds.xMin..xMax`, baseline y=0
   *  (or bounds.yMin when all values share its sign convention). */
  readonly bounds: Bounds;
  readonly items: readonly Bar[];
  readonly valueLabels?: boolean;
}

/** Axis-aligned rectangle, `at` = center, width/height in world units.
 *  The workhorse for heatmap cells, tokens, matrix blocks, film frames. */
export interface RectNode extends NodeBase {
  readonly kind: "rect";
  readonly at: Vec2;
  readonly width: number;
  readonly height: number;
}

export interface TextNode extends NodeBase {
  readonly kind: "text";
  readonly at: Vec2;
  readonly text: string;
  readonly align?: "left" | "center" | "right";
}

/** KaTeX source. Canvas2D draws a serif fallback; DOM overlay / export
 *  should use `texToHtml` (cached) for real typesetting. */
export interface TexNode extends NodeBase {
  readonly kind: "tex";
  readonly at: Vec2;
  readonly tex: string;
  readonly align?: "left" | "center" | "right";
}

/* ---- 3D nodes (Three.js renderer; Canvas2D ignores them) ---- */

export interface Grid3dNode extends NodeBase {
  readonly kind: "grid3d";
  readonly size?: number;
  readonly divisions?: number;
}

export interface Cube3dNode extends NodeBase {
  readonly kind: "cube3d";
  /** Transform applied to the unit cube [-1,1]^3, interpolated from
   *  identity by `progress` (0..1) so t can animate the transform. */
  readonly matrix: Mat3;
  readonly progress?: number;
}

export interface Vector3dNode extends NodeBase {
  readonly kind: "vector3d";
  readonly from: Vec3;
  readonly to: Vec3;
  readonly label?: string;
}

export type SceneNode =
  | AxesNode
  | PlotNode
  | LineNode
  | VectorNode
  | PointNode
  | CircleNode
  | ParticlesNode
  | BarsNode
  | RectNode
  | TextNode
  | TexNode
  | Grid3dNode
  | Cube3dNode
  | Vector3dNode;

export type NodeKind = SceneNode["kind"];

export const NODE_KINDS_3D: ReadonlySet<NodeKind> = new Set(["grid3d", "cube3d", "vector3d"]);

/** A slider the UI (or LLM) declares. Templates own these; the IR carries
 *  them so a saved artifact re-opens with its controls intact. */
export interface ParamDef {
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly default: number;
  readonly unit?: string;
  /** KaTeX for the slider label, e.g. "\\theta_0". */
  readonly tex?: string;
}

export type ParamValues = Readonly<Record<string, number>>;

export interface Timeline {
  /** Seconds. t passed to renderers/templates is in [0, duration]. */
  readonly duration: number;
  readonly loop?: boolean;
  readonly fps?: number;
}

export interface SceneIR {
  readonly version: 1;
  readonly id: string;
  readonly title: string;
  readonly background?: string;
  readonly bounds: Bounds;
  readonly timeline: Timeline;
  readonly params?: readonly ParamDef[];
  readonly nodes: readonly SceneNode[];
}

/* ---------------- Zod schema (validator for LLM / file input) ---------------- */

const vec2 = z.tuple([z.number(), z.number()]);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const mat3 = z.tuple([
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
]);
const bounds = z
  .object({
    xMin: z.number(),
    xMax: z.number(),
    yMin: z.number(),
    yMax: z.number(),
  })
  .refine((b) => b.xMax > b.xMin && b.yMax > b.yMin, "bounds must be non-empty");
const style = z
  .object({
    stroke: z.string().optional(),
    fill: z.string().optional(),
    width: z.number().positive().optional(),
    opacity: z.number().min(0).max(1).optional(),
    dash: z.array(z.number().nonnegative()).optional(),
    fontSize: z.number().positive().optional(),
  })
  .optional();
const base = {
  id: z.string().min(1),
  layer: z.enum(["static", "dynamic"]).optional(),
  style,
  visible: z.boolean().optional(),
};
const align = z.enum(["left", "center", "right"]).optional();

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
  z.object({
    ...base,
    kind: z.literal("grid3d"),
    size: z.number().positive().optional(),
    divisions: z.number().int().positive().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("cube3d"),
    matrix: mat3,
    progress: z.number().min(0).max(1).optional(),
  }),
  z.object({
    ...base,
    kind: z.literal("vector3d"),
    from: vec3,
    to: vec3,
    label: z.string().optional(),
  }),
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
  bounds,
  timeline: z.object({
    duration: z.number().positive(),
    loop: z.boolean().optional(),
    fps: z.number().positive().optional(),
  }),
  params: z.array(paramDefSchema).optional(),
  nodes: z.array(frameNodeSchema),
});

/** Parse untrusted JSON (LLM output / shared file) into a SceneIR. */
export function parseFrameScene(input: unknown): SceneIR {
  return frameSceneSchema.parse(input) as SceneIR;
}

export function isFrameScene(input: unknown): input is SceneIR {
  return frameSceneSchema.safeParse(input).success;
}
