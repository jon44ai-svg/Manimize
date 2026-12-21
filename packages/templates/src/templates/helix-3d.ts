import type { Vec3 } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -3.4, xMax: 3.4, yMin: -2.4, yMax: 2.4 };
const DURATION = 8;
const SAMPLES = 256;
const PARAMS = [
  { key: "radius", label: "Radius", min: 0.4, max: 2.2, step: 0.05, default: 1.3 },
  { key: "turns", label: "Turns", min: 1, max: 6, step: 0.25, default: 3 },
  { key: "height", label: "Height", min: 1, max: 5, step: 0.1, default: 3.2 },
] as const;

/** Helix point at parameter u in [0,1]: (r cos, r sin, height*u - height/2). */
export function helixPoint(radius: number, turns: number, height: number, u: number): Vec3 {
  const angle = turns * Math.PI * 2 * u;
  return [radius * Math.cos(angle), radius * Math.sin(angle), height * u - height / 2];
}

/** Unit tangent of the helix at u (derivative, normalized). */
export function helixTangent(radius: number, turns: number, height: number, u: number): Vec3 {
  const angle = turns * Math.PI * 2 * u;
  const omega = turns * Math.PI * 2;
  const derivative: Vec3 = [
    -radius * omega * Math.sin(angle),
    radius * omega * Math.cos(angle),
    height,
  ];
  const length = Math.hypot(...derivative);
  return [derivative[0] / length, derivative[1] / length, derivative[2] / length];
}

export const helix3d = defineTemplate({
  id: "helix-3d",
  title: "Helix + tangent (3D)",
  description:
    "Parametric helix tube with a moving point and its tangent vector; colorblind palette, drag to orbit.",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => [
    `\\mathbf{r}(t) = (${fmt(num(p, "radius"))}\\cos t,\\ ${fmt(num(p, "radius"))}\\sin t,\\ ct)`,
  ],
  build: (p, t) => {
    const radius = num(p, "radius");
    const turns = num(p, "turns");
    const height = num(p, "height");
    const points: Vec3[] = [];
    for (let i = 0; i < SAMPLES; i += 1) {
      points.push(helixPoint(radius, turns, height, i / (SAMPLES - 1)));
    }
    const u = t / DURATION;
    const at = helixPoint(radius, turns, height, u);
    const tangent = helixTangent(radius, turns, height, u);
    const tip: Vec3 = [
      at[0] + tangent[0] * 1.4,
      at[1] + tangent[1] * 1.4,
      at[2] + tangent[2] * 1.4,
    ];
    const markers = points
      .filter((_, i) => i % 32 === 0)
      .map((point) => ({ at: point, value: point[2] }));
    return baseScene(
      "helix-3d",
      "Helix + tangent (3D)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      [
        {
          id: "axes",
          kind: "axes3d",
          layer: "static",
          xRange: [-2.6, 2.6],
          yRange: [-2.6, 2.6],
          zRange: [-2.8, 2.8],
          xLabel: "x",
          yLabel: "y",
          zLabel: "z",
        },
        { id: "helix", kind: "curve3d", points, color: "primary" },
        {
          id: "markers",
          kind: "points3d",
          items: markers,
          colormap: "colorblind",
          valueRange: [-height / 2, height / 2],
          radius: 0.11,
        },
        {
          id: "point",
          kind: "solid3d",
          shape: "sphere",
          center: at,
          radius: 0.16,
          color: "accent",
        },
        { id: "tangent", kind: "vector3d", from: at, to: tip, label: "r'(t)", color: "secondary" },
        texLabel(
          "formula",
          -3.3,
          2.1,
          "\\mathbf{r}(t) = (r\\cos t, r\\sin t, ct)",
          COLORS.yellow,
          17,
        ),
      ],
      {
        palette: "colorblind",
        camera3d: { azimuthDeg: -38, elevationDeg: 24, distance: 10.5, target: [0, 0, 0] },
      },
    );
  },
});
