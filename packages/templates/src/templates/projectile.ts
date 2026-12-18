import type { Particle } from "@manimize/ir/frame";
import { projectileAt, projectileFlightTime, projectileRange } from "../math.js";
import { COLORS, axes, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const PARAMS = [
  {
    key: "v0",
    label: "Launch speed",
    min: 4,
    max: 18,
    step: 0.5,
    default: 12,
    unit: "m/s",
    tex: "v_0",
  },
  {
    key: "angle",
    label: "Launch angle",
    min: 10,
    max: 80,
    step: 1,
    default: 50,
    unit: "°",
    tex: "\\theta",
  },
  {
    key: "gravity",
    label: "Gravity",
    min: 1,
    max: 25,
    step: 0.1,
    default: 9.8,
    unit: "m/s²",
    tex: "g",
  },
] as const;

export const projectile = defineTemplate({
  id: "projectile",
  title: "Projectile motion",
  description: "Ballistic trajectory with velocity vector; range R=v₀²sin(2θ)/g.",
  params: PARAMS,
  // Duration is nominal; the scene freezes at landing (loop restarts).
  duration: 4,
  texLabels: (p) => {
    const th = (num(p, "angle") * Math.PI) / 180;
    return [
      `R = \\frac{v_0^2 \\sin 2\\theta}{g} \\approx ${fmt(projectileRange(num(p, "v0"), th, num(p, "gravity")), 1)}\\,\\mathrm{m}`,
    ];
  },
  build: (p, t) => {
    const v0 = num(p, "v0"),
      g = num(p, "gravity");
    const th = (num(p, "angle") * Math.PI) / 180;
    const range = projectileRange(v0, th, g);
    const flight = projectileFlightTime(v0, th, g);
    const peak = (v0 * Math.sin(th)) ** 2 / (2 * g);
    const bounds = {
      xMin: -1,
      xMax: Math.max(6, range * 1.12),
      yMin: -1.2,
      yMax: Math.max(4, peak * 1.35),
    };
    const tt = Math.min(t, flight);
    const s = projectileAt(tt, v0, th, g);
    const trajectory: Particle[] = Array.from({ length: 61 }, (_, i) => {
      const st = projectileAt((flight * i) / 60, v0, th, g);
      return { at: [st.x, st.y] as const, radius: 2.2, color: COLORS.blue, opacity: 0.5 };
    });
    const vScale = 0.22;
    return baseScene("projectile", "Projectile motion", bounds, 4, true, PARAMS, [
      axes(bounds, { xLabel: "x (m)", yLabel: "y (m)" }),
      { id: "trajectory", kind: "particles", layer: "static", items: trajectory },
      {
        id: "range-mark",
        kind: "point",
        layer: "static",
        at: [range, 0],
        radius: 5,
        style: { fill: COLORS.green },
      },
      {
        id: "velocity",
        kind: "vector",
        from: [s.x, s.y],
        to: [s.x + s.vx * vScale, s.y + s.vy * vScale],
        style: { stroke: COLORS.yellow, fill: COLORS.yellow, width: 2.5 },
      },
      {
        id: "ball",
        kind: "circle",
        center: [s.x, s.y],
        radius: 0.28,
        style: { fill: COLORS.red, stroke: COLORS.red },
      },
      texLabel(
        "range",
        bounds.xMin + 0.3,
        bounds.yMax - 0.45,
        `R \\approx ${fmt(range, 1)}\\,\\mathrm{m},\\quad t_{flight} \\approx ${fmt(flight)}\\,\\mathrm{s}`,
        COLORS.green,
      ),
      texLabel(
        "state",
        bounds.xMin + 0.3,
        bounds.yMax - 1.05,
        `x = ${fmt(s.x, 1)},\\quad y = ${fmt(s.y, 1)},\\quad v_y = ${fmt(s.vy, 1)}`,
        COLORS.muted,
        17,
      ),
    ]);
  },
});
