import type { Particle, SceneNode } from "@manimize/ir/frame";
import { mulberry32 } from "@manimize/renderer";
import { vectorFieldAt } from "../math.js";
import { COLORS, axes, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -5, xMax: 5, yMin: -3.4, yMax: 3.4 };
const PARAMS = [
  { key: "strength", label: "Strength", min: 0.2, max: 3, step: 0.05, default: 1.2 },
  { key: "radial", label: "Sink ←→ source", min: -1, max: 1, step: 0.05, default: 0 },
  { key: "particles", label: "Tracer particles", min: 0, max: 80, step: 1, default: 36 },
] as const;

/** Advect a tracer from a seeded start for time t (RK2, fixed dt). */
function advect(
  x0: number,
  y0: number,
  t: number,
  strength: number,
  radial: number,
): readonly [number, number] {
  const dt = 1 / 60;
  let x = x0,
    y = y0;
  const steps = Math.round((t % 8) / dt);
  for (let i = 0; i < steps; i++) {
    const [vx, vy] = vectorFieldAt(x, y, strength, radial);
    const [mx, my] = vectorFieldAt(x + (vx * dt) / 2, y + (vy * dt) / 2, strength, radial);
    x += mx * dt;
    y += my * dt;
    if (Math.abs(x) > 6 || Math.abs(y) > 4.5) break;
  }
  return [x, y];
}

export const vectorField = defineTemplate({
  id: "vector-field",
  title: "Vector field",
  description: "Swirl field F(x,y) with tracer particles advected through it.",
  params: PARAMS,
  duration: 8,
  texLabels: (p) => [`\\vec{F}(x,y) = ${fmt(num(p, "strength"))}\\,\\frac{(-y,\\,x)}{x^2+y^2}`],
  build: (p, t) => {
    const strength = num(p, "strength"),
      radial = num(p, "radial");
    const arrows: SceneNode[] = [];
    for (let gx = -4.5; gx <= 4.5; gx += 0.9) {
      for (let gy = -3; gy <= 3.01; gy += 0.85) {
        const [vx, vy] = vectorFieldAt(gx, gy, strength, radial);
        const mag = Math.hypot(vx, vy);
        if (mag < 1e-6) continue;
        const len = Math.min(0.42, 0.16 + mag * 0.22);
        arrows.push({
          id: `v-${gx.toFixed(1)}-${gy.toFixed(1)}`,
          kind: "vector",
          layer: "static",
          from: [gx, gy],
          to: [gx + (vx / mag) * len, gy + (vy / mag) * len],
          style: { stroke: COLORS.blue, fill: COLORS.blue, width: 1.6, opacity: 0.75 },
        });
      }
    }
    const rand = mulberry32(42);
    const count = Math.round(num(p, "particles"));
    const items: Particle[] = Array.from({ length: count }, () => {
      const x0 = -4.6 + rand() * 9.2;
      const y0 = -3.1 + rand() * 6.2;
      return { at: advect(x0, y0, t, strength, radial), radius: 3.5, color: COLORS.yellow };
    });
    return baseScene("vector-field", "Vector field", BOUNDS, 8, true, PARAMS, [
      axes(BOUNDS, { grid: false }),
      ...arrows,
      { id: "tracers", kind: "particles", items },
      texLabel(
        "formula",
        -4.8,
        3.05,
        `\\vec{F}(x,y) = ${fmt(strength)}\\,\\frac{(-y,\\,x)}{x^2+y^2}`,
        COLORS.blue,
      ),
    ]);
  },
});
