import type { PaletteName } from "./color.js";
import type { Camera3d, SceneNode3d } from "./frame-3d.js";
import { frameSceneSchema } from "./frame-schema.js";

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
 * - Coordinates are world units, y-up for 2D. Wave-4 3D nodes
 *   (frame-3d.ts) are math z-up; renderers own the world→screen map.
 * - Node kinds are a discriminated union on `kind`, versioned by
 *   `SceneIR.version`. Add kinds, don't mutate existing ones. Zod
 *   validators live in frame-schema.ts / frame-schema-3d.ts.
 */

export type {
  Axes3dNode,
  Camera3d,
  Curve3dNode,
  Line3dNode,
  Point3dItem,
  Points3dNode,
  Range3,
  SceneNode3d,
  Solid3dNode,
  SolidShape,
  Surface3dNode,
  Vector3dNode,
} from "./frame-3d.js";
export { frameNodeSchema, frameSceneSchema, paramDefSchema } from "./frame-schema.js";
// Color/limits ride the frame subpath so renderers/templates resolve
// tokens and caps without importing the authoring schema (zod).
export {
  COLOR_TOKENS,
  DEFAULT_PALETTE,
  PALETTES,
  PALETTE_NAMES,
  colormapColor,
  contrastRatio,
  resolveColor,
  type ColorToken,
  type ColormapName,
  type Palette,
  type PaletteName,
} from "./color.js";
export { IR_LIMITS } from "./limits.js";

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

export interface NodeBase {
  readonly id: string;
  readonly layer?: Layer;
  readonly style?: Style;
  readonly visible?: boolean;
  /** Resolved #rrggbb (adapter) or palette token (hand-authored frame);
   *  renderers resolve tokens against SceneIR.palette. */
  readonly color?: string;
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

/* ---- Legacy 3D nodes (Three-native y-up; Canvas2D ignores them) ---- */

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
  | SceneNode3d;

export type NodeKind = SceneNode["kind"];

export const NODE_KINDS_3D: ReadonlySet<NodeKind> = new Set([
  "grid3d",
  "cube3d",
  "axes3d",
  "surface3d",
  "points3d",
  "line3d",
  "vector3d",
  "curve3d",
  "solid3d",
]);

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
  /** Named palette for token colors / default colormap (color.ts). */
  readonly palette?: PaletteName;
  /** Baked 3D camera; export renders exactly this view. */
  readonly camera3d?: Camera3d;
  readonly bounds: Bounds;
  readonly timeline: Timeline;
  readonly params?: readonly ParamDef[];
  readonly nodes: readonly SceneNode[];
}

/** Parse untrusted JSON (LLM output / shared file) into a SceneIR. */
export function parseFrameScene(input: unknown): SceneIR {
  return frameSceneSchema.parse(input) as SceneIR;
}

export function isFrameScene(input: unknown): input is SceneIR {
  return frameSceneSchema.safeParse(input).success;
}
