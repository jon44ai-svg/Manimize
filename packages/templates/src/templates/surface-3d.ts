import type { Surface3dNode, Vec3 } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -3.4, xMax: 3.4, yMin: -2.4, yMax: 2.4 };
const RANGE = 3.2;
const DURATION = 6;
const PARAMS = [
  { key: "amp", label: "Amplitude", min: 0, max: 2, step: 0.05, default: 1 },
  { key: "freq", label: "Frequency", min: 0.4, max: 3, step: 0.05, default: 1.1 },
  // Capped at 64x64: the Mali-G68-conscious default budget (IR_LIMITS).
  { key: "resolution", label: "Mesh resolution", min: 16, max: 64, step: 8, default: 48 },
] as const;

/** z = amp * sin(freq*x - phase) * cos(freq*y), phase loops with t. */
export function surfaceHeight(
  amp: number,
  freq: number,
  phase: number,
  x: number,
  y: number,
): number {
  return amp * Math.sin(freq * x - phase) * Math.cos(freq * y);
}

function sampleSurface(p: Record<string, number>, t: number): Surface3dNode {
  const amp = num(p, "amp");
  const freq = num(p, "freq");
  const resolution = Math.round(num(p, "resolution"));
  const phase = (t / DURATION) * Math.PI * 2;
  const points: Vec3[] = [];
  const values: number[] = [];
  for (let row = 0; row < resolution; row += 1) {
    const y = -RANGE + (2 * RANGE * row) / (resolution - 1);
    for (let col = 0; col < resolution; col += 1) {
      const x = -RANGE + (2 * RANGE * col) / (resolution - 1);
      const z = surfaceHeight(amp, freq, phase, x, y);
      points.push([x, y, z]);
      values.push(z);
    }
  }
  return {
    id: "surface",
    kind: "surface3d",
    points,
    columns: resolution,
    rows: resolution,
    values,
    valueRange: [-amp, amp],
    colormap: "viridis",
    wireframe: true,
  };
}

export const surface3d = defineTemplate({
  id: "surface-3d",
  title: "Surface z = sin(x)·cos(y) (3D)",
  description:
    "Height-colored surface mesh with amplitude/frequency/resolution sliders; drag to orbit, pinch to zoom.",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => [
    `z = ${fmt(num(p, "amp"))} \\sin(${fmt(num(p, "freq"))}x - t) \\cos(${fmt(num(p, "freq"))}y)`,
  ],
  build: (p, t) =>
    baseScene(
      "surface-3d",
      "Surface z = sin(x)·cos(y) (3D)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      [
        {
          id: "axes",
          kind: "axes3d",
          layer: "static",
          xRange: [-RANGE, RANGE],
          yRange: [-RANGE, RANGE],
          zRange: [-2, 2],
          xLabel: "x",
          yLabel: "y",
          zLabel: "z",
        },
        sampleSurface(p, t),
        texLabel(
          "formula",
          -3.3,
          2.1,
          "z = A \\sin(\\omega x - t) \\cos(\\omega y)",
          COLORS.yellow,
          17,
        ),
      ],
      {
        palette: "viridis",
        camera3d: { azimuthDeg: -52, elevationDeg: 34, distance: 11.5, target: [0, 0, 0] },
      },
    ),
});
