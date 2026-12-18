import type { Mat3 } from "@manimize/ir/frame";
import {
  determinant3,
  easeInOut,
  multiplyMat3,
  rotationX,
  rotationY,
  scale3,
} from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -5, xMax: 5, yMin: -3.4, yMax: 3.4 };
const PARAMS = [
  { key: "rotY", label: "Rotate Y", min: -180, max: 180, step: 1, default: 50, unit: "°" },
  { key: "rotX", label: "Rotate X", min: -90, max: 90, step: 1, default: 25, unit: "°" },
  { key: "scaleX", label: "Scale X", min: 0.3, max: 2.2, step: 0.05, default: 1.4 },
  { key: "shear", label: "Shear XY", min: -1, max: 1, step: 0.05, default: 0.3 },
] as const;

const DEG = Math.PI / 180;

/** M = R_y · R_x · Shear · Scale. Columns are where î, ĵ, k̂ land. */
export function transformMatrix(p: Record<string, number>): Mat3 {
  const shear: Mat3 = [1, num(p, "shear"), 0, 0, 1, 0, 0, 0, 1];
  return multiplyMat3(
    rotationY(num(p, "rotY") * DEG),
    multiplyMat3(
      rotationX(num(p, "rotX") * DEG),
      multiplyMat3(shear, scale3(num(p, "scaleX"), 1, 1)),
    ),
  );
}

const matrixTex = (m: Mat3): string =>
  `M = \\begin{pmatrix} ${[0, 1, 2]
    .map((r) => [0, 1, 2].map((c) => fmt(m[r * 3 + c] ?? 0)).join(" & "))
    .join(" \\\\ ")} \\end{pmatrix}`;

export const matrixTransform3d = defineTemplate({
  id: "matrix-transform-3d",
  title: "Matrix transform (3D)",
  description:
    "Unit cube + basis vectors morph under M = Ry·Rx·Shear·Scale; drag to orbit (Three.js).",
  params: PARAMS,
  duration: 5,
  texLabels: (p) => {
    const m = transformMatrix(p);
    return [matrixTex(m), `\\det M = ${fmt(determinant3(m))}`];
  },
  build: (p, t) => {
    const m = transformMatrix(p);
    // Animate identity → M over the first 3s, hold, (loop restarts).
    const progress = easeInOut(Math.min(1, t / 3));
    return baseScene("matrix-transform-3d", "Matrix transform (3D)", BOUNDS, 5, true, PARAMS, [
      { id: "grid", kind: "grid3d", layer: "static", size: 8, divisions: 8 },
      {
        id: "cube",
        kind: "cube3d",
        matrix: m,
        progress,
        style: { stroke: COLORS.fg, opacity: 0.95 },
      },
      // TeX nodes are for the shell overlay / export; Three ignores them.
      texLabel("matrix", -4.8, 3, matrixTex(m), COLORS.blue, 17),
      texLabel("det", -4.8, 2.1, `\\det M = ${fmt(determinant3(m))}`, COLORS.yellow, 17),
    ]);
  },
});
