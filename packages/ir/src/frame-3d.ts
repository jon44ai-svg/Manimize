import type { PaletteName } from "./color.js";
import type { NodeBase, Vec3 } from "./frame.js";

/**
 * Frame IR 3D nodes (wave 4): sampled, concrete geometry in math
 * coordinates (x right, y depth, z up). The Three.js adapter owns the
 * map into y-up space. Legacy grid3d/cube3d (frame.ts) keep their
 * original Three-native y-up meaning; every kind here is z-up,
 * including vector3d. See docs/3D-COLOR.md.
 */

export type Range3 = readonly [number, number];

/** Baked orbit camera; azimuth around +z from +x, elevation above xy. */
export interface Camera3d {
  readonly azimuthDeg: number;
  readonly elevationDeg: number;
  readonly distance: number;
  readonly target?: Vec3;
}

export interface Axes3dNode extends NodeBase {
  readonly kind: "axes3d";
  readonly xRange: Range3;
  readonly yRange: Range3;
  readonly zRange: Range3;
  readonly xLabel?: string;
  readonly yLabel?: string;
  readonly zLabel?: string;
  readonly grid?: boolean;
}

export interface Surface3dNode extends NodeBase {
  readonly kind: "surface3d";
  /** Row-major grid vertices (row = y), columns × rows entries.
   *  Null = non-finite sample; triangles touching it are skipped. */
  readonly points: readonly (Vec3 | null)[];
  readonly columns: number;
  readonly rows: number;
  /** Scalar per vertex for colormap coloring, same layout as points. */
  readonly values: readonly (number | null)[];
  readonly valueRange: Range3;
  readonly colormap?: PaletteName;
  readonly wireframe?: boolean;
}

export interface Point3dItem {
  readonly at: Vec3;
  readonly color?: string;
  readonly size?: number;
  readonly value?: number;
}

export interface Points3dNode extends NodeBase {
  readonly kind: "points3d";
  readonly items: readonly Point3dItem[];
  readonly size?: number;
  readonly colormap?: PaletteName;
  readonly valueRange?: Range3;
}

export interface Line3dNode extends NodeBase {
  readonly kind: "line3d";
  readonly points: readonly Vec3[];
}

export interface Vector3dNode extends NodeBase {
  readonly kind: "vector3d";
  readonly from: Vec3;
  readonly to: Vec3;
  readonly label?: string;
}

export interface Curve3dNode extends NodeBase {
  readonly kind: "curve3d";
  readonly points: readonly Vec3[];
}

export type SolidShape = "sphere" | "box" | "cone" | "cylinder";

export interface Solid3dNode extends NodeBase {
  readonly kind: "solid3d";
  readonly shape: SolidShape;
  readonly center: Vec3;
  readonly radius?: number;
  readonly height?: number;
  readonly dimensions?: Vec3;
  readonly wireframe?: boolean;
}

export type SceneNode3d =
  | Axes3dNode
  | Surface3dNode
  | Points3dNode
  | Line3dNode
  | Vector3dNode
  | Curve3dNode
  | Solid3dNode;
