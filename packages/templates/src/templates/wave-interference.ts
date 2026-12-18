import type { Particle } from "@manimize/ir/frame";
import { clamp } from "@manimize/renderer";
import { waveInterferenceAt } from "../math.js";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

const BOUNDS = { xMin: -5.2, xMax: 5.2, yMin: -3.4, yMax: 3.4 };
const PARAMS = [
  {
    key: "separation",
    label: "Source separation",
    min: 0.6,
    max: 5,
    step: 0.1,
    default: 2.4,
    tex: "d",
  },
  {
    key: "wavelength",
    label: "Wavelength",
    min: 0.5,
    max: 3,
    step: 0.05,
    default: 1.2,
    tex: "\\lambda",
  },
  { key: "amplitude", label: "Amplitude", min: 0.3, max: 2, step: 0.05, default: 1, tex: "A" },
] as const;

/** Diverging colour: blue trough → dark zero → yellow crest. */
function waveColor(v: number): string {
  const k = clamp(Math.abs(v), 0, 1);
  return v >= 0
    ? `rgba(255,214,64,${(0.12 + 0.88 * k).toFixed(3)})`
    : `rgba(88,196,221,${(0.12 + 0.88 * k).toFixed(3)})`;
}

export const waveInterference = defineTemplate({
  id: "wave-interference",
  title: "Wave interference",
  description: "Two point sources; constructive/destructive interference fringes.",
  params: PARAMS,
  duration: 6,
  texLabels: (p) => [
    `d = ${fmt(num(p, "separation"), 1)},\\quad \\lambda = ${fmt(num(p, "wavelength"))}`,
    "d\\sin\\theta = m\\lambda",
  ],
  build: (p, t) => {
    const d = num(p, "separation"),
      lam = num(p, "wavelength"),
      amp = num(p, "amplitude");
    const items: Particle[] = [];
    for (let x = -5; x <= 5.001; x += 0.25) {
      for (let y = -3.2; y <= 3.201; y += 0.25) {
        const v = waveInterferenceAt(x, y, t, d, lam, amp);
        items.push({
          at: [x, y],
          radius: 3.4,
          color: waveColor(v / (amp * 1.4)),
          opacity: 0.25 + 0.75 * clamp(Math.abs(v) / (amp * 1.4), 0, 1),
        });
      }
    }
    return baseScene("wave-interference", "Wave interference", BOUNDS, 6, true, PARAMS, [
      { id: "field", kind: "particles", items },
      { id: "source-l", kind: "point", at: [-d / 2, 0], radius: 6, style: { fill: COLORS.red } },
      { id: "source-r", kind: "point", at: [d / 2, 0], radius: 6, style: { fill: COLORS.red } },
      texLabel("cond", -5, 3.05, "d\\sin\\theta = m\\lambda", COLORS.yellow),
      texLabel(
        "params",
        -5,
        2.55,
        `d = ${fmt(d, 1)},\\quad \\lambda = ${fmt(lam)}`,
        COLORS.muted,
        17,
      ),
    ]);
  },
});
