import type { AxesNode, Bounds, Camera3d, PaletteName, SceneIR, TexNode } from "@manimize/ir/frame";

/** Manim-ish palette on the renderer's dark background. */
export const COLORS = {
  blue: "#58c4dd",
  green: "#83c167",
  yellow: "#ffff00",
  red: "#fc6255",
  purple: "#c792ea",
  orange: "#ff9f43",
  pink: "#ff7eb6",
  fg: "#e8eaf0",
  muted: "rgba(232,234,240,0.55)",
} as const;

export const BG = "#0f1115";

export const axes = (bounds: Bounds, extra: Partial<AxesNode> = {}): AxesNode => ({
  id: "axes",
  kind: "axes",
  layer: "static",
  bounds,
  xLabel: "x",
  yLabel: "y",
  ...extra,
});

export const texLabel = (
  id: string,
  x: number,
  y: number,
  tex: string,
  color: string = COLORS.fg,
  fontSize = 20,
): TexNode => ({
  id,
  kind: "tex",
  at: [x, y],
  tex,
  align: "left",
  style: { fill: color, fontSize },
});

export interface BaseSceneExtra {
  readonly palette?: PaletteName;
  readonly camera3d?: Camera3d;
}

export function baseScene(
  id: string,
  title: string,
  bounds: Bounds,
  duration: number,
  loop: boolean,
  params: SceneIR["params"],
  nodes: SceneIR["nodes"],
  extra: BaseSceneExtra = {},
): SceneIR {
  return {
    version: 1,
    id,
    title,
    background: BG,
    ...(extra.palette !== undefined ? { palette: extra.palette } : {}),
    ...(extra.camera3d !== undefined ? { camera3d: extra.camera3d } : {}),
    bounds,
    timeline: { duration, loop, fps: 60 },
    ...(params ? { params } : {}),
    nodes,
  };
}

/** Compact number for TeX labels: 2.50 → "2.5", 3 → "3". */
export const fmt = (v: number, digits = 2): string => String(Number(v.toFixed(digits)));
