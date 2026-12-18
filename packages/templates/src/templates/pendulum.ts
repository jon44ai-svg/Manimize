import type { Particle } from "@manimize/ir/frame";
import { pendulumPeriod, pendulumStatesAt } from "../math.js";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -4.2, xMax: 4.2, yMin: -3.6, yMax: 1.4 };
const PIVOT: readonly [number, number] = [0, 1];
const PARAMS = [
  {
    key: "length",
    label: "Length",
    min: 1,
    max: 3.6,
    step: 0.05,
    default: 2.6,
    unit: "m",
    tex: "L",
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
  {
    key: "angle",
    label: "Release angle",
    min: 5,
    max: 80,
    step: 1,
    default: 45,
    unit: "°",
    tex: "\\theta_0",
  },
  { key: "damping", label: "Damping", min: 0, max: 0.5, step: 0.01, default: 0.02 },
] as const;

export const pendulum = defineTemplate({
  id: "pendulum",
  title: "Pendulum",
  description: "Nonlinear pendulum θ''=−(g/L)sinθ integrated with RK4; period T=2π√(L/g).",
  params: PARAMS,
  duration: 10,
  texLabels: (p) => [
    "\\ddot{\\theta} = -\\frac{g}{L}\\sin\\theta",
    `T = 2\\pi\\sqrt{\\frac{L}{g}} \\approx ${fmt(pendulumPeriod(num(p, "length"), num(p, "gravity")))}\\,\\mathrm{s}`,
  ],
  build: (p, t) => {
    const L = num(p, "length"),
      g = num(p, "gravity");
    const theta0 = (num(p, "angle") * Math.PI) / 180;
    const damping = num(p, "damping");
    // One RK4 pass for bob + fading trail (deterministic in t).
    const trailTimes = Array.from({ length: 28 }, (_, i) => Math.max(0, t - (i + 1) * 0.045));
    const states = pendulumStatesAt([t, ...trailTimes], L, g, theta0, damping);
    const toBob = (theta: number): readonly [number, number] => [
      PIVOT[0] + L * Math.sin(theta),
      PIVOT[1] - L * Math.cos(theta),
    ];
    const theta = states[0]?.theta ?? theta0;
    const bob = toBob(theta);
    const trail: Particle[] = trailTimes.map((_, i) => ({
      at: toBob(states[i + 1]?.theta ?? theta0),
      radius: 3,
      color: COLORS.orange,
      opacity: 0.55 * (1 - i / 28),
    }));
    return baseScene("pendulum", "Pendulum", BOUNDS, 10, true, PARAMS, [
      {
        id: "ceiling",
        kind: "line",
        layer: "static",
        from: [-1.2, PIVOT[1]],
        to: [1.2, PIVOT[1]],
        style: { stroke: COLORS.muted, width: 3 },
      },
      {
        id: "rest",
        kind: "line",
        layer: "static",
        from: PIVOT,
        to: [PIVOT[0], PIVOT[1] - L],
        style: { stroke: COLORS.muted, width: 1, dash: [4, 5] },
      },
      { id: "trail", kind: "particles", items: trail },
      { id: "rod", kind: "line", from: PIVOT, to: bob, style: { stroke: COLORS.fg, width: 2.5 } },
      { id: "pivot", kind: "point", at: PIVOT, radius: 5, style: { fill: COLORS.fg } },
      {
        id: "bob",
        kind: "circle",
        center: bob,
        radius: 0.24,
        style: { fill: COLORS.orange, stroke: COLORS.orange },
      },
      texLabel("eq", -4, 1.15, "\\ddot{\\theta} = -\\frac{g}{L}\\sin\\theta", COLORS.orange),
      texLabel(
        "period",
        -4,
        0.62,
        `T \\approx ${fmt(pendulumPeriod(L, g))}\\,\\mathrm{s},\\quad \\theta = ${fmt((theta * 180) / Math.PI, 0)}^\\circ`,
        COLORS.muted,
        17,
      ),
    ]);
  },
});
