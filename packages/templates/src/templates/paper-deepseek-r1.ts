import type { RectNode, SceneNode, Vec2 } from "@manimize/ir/frame";
import { mulberry32 } from "@manimize/renderer";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * DeepSeek-R1 — DeepSeek-AI 2025 (arXiv:2501.12948).
 * GRPO (Group Relative Policy Optimization): sample a group of G
 * responses to one prompt, score them, and use each reward's deviation
 * from the GROUP MEAN (normalized by group std) as its advantage —
 * no learned critic/value network. Pure RL on verifiable rewards made
 * reasoning length grow on its own, with emergent self-verification
 * (the "aha moment").
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 12;
const PARAMS = [
  { key: "group", label: "Group size G", min: 4, max: 16, step: 1, default: 8, tex: "G" },
  { key: "spread", label: "Reward spread", min: 0.2, max: 2, step: 0.05, default: 1 },
  { key: "beta", label: "KL beta", min: 0, max: 0.2, step: 0.005, default: 0.04, tex: "\\beta" },
] as const;

/* ---- small deterministic helpers (duplicated per paper template) ---- */
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const clamp01 = (v: number): number => clamp(v, 0, 1);
const smooth = (a: number, b: number, t: number): number => {
  const u = clamp01((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const rect = (n: RectNode): SceneNode => n;
const texC = (
  id: string,
  x: number,
  y: number,
  tex: string,
  color: string,
  fontSize = 16,
): SceneNode => ({
  id,
  kind: "tex",
  at: [x, y],
  tex,
  align: "center",
  style: { fill: color, fontSize },
});
const textC = (
  id: string,
  x: number,
  y: number,
  text: string,
  color: string,
  fontSize = 16,
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text,
  align: "center",
  style: { fill: color, fontSize },
});

/* Seeded per-sample character: reward z-score + path wiggle. Fixed seed
 * (2501, the arXiv month) ⇒ same group every frame, only sliders move it. */
const MAXG = 16;
const rand = mulberry32(2501);
const Z = Array.from({ length: MAXG }, () => (rand() + rand() + rand() - 1.5) * 1.15);
const WIGGLE = Array.from({ length: MAXG }, () => ({
  freq: 2.2 + rand() * 2.6,
  phase: rand() * Math.PI * 2,
  amp: 0.05 + rand() * 0.09,
}));

export const paperDeepseekR1 = defineTemplate({
  id: "paper-deepseek-r1",
  title: "DeepSeek-R1 / GRPO (2025)",
  description:
    "DeepSeek-R1: GRPO samples a group of responses, advantage = reward vs group mean (no critic); RL alone grows reasoning length and emergent self-verification (arXiv:2501.12948).",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => {
    const g = Math.round(num(p, "group"));
    const beta = num(p, "beta");
    return [
      `\\hat{A}_i = \\frac{r_i - \\mathrm{mean}(r_1..r_{${g}})}{\\mathrm{std}(r_1..r_{${g}})} \\quad \\text{(no critic)}`,
      `\\mathcal{J}_{\\mathrm{GRPO}} = \\mathbb{E}\\left[\\tfrac{1}{G}\\textstyle\\sum_i \\min(\\rho_i\\hat{A}_i,\\, \\mathrm{clip}(\\rho_i)\\hat{A}_i)\\right] - \\beta\\, D_{\\mathrm{KL}}[\\pi_\\theta \\| \\pi_{\\mathrm{ref}}],\\ \\beta=${fmt(beta, 3)}`,
      "\\text{verifiable reward} \\Rightarrow \\text{longer reasoning, emergent self-checking (``aha moment'')}",
    ];
  },
  build: (p, t) => {
    const G = Math.round(num(p, "group"));
    const spread = num(p, "spread");
    const beta = num(p, "beta");
    const u = t / DURATION;

    // Phases: sample group → score vs mean → policy update → longer reasoning.
    const sampleP = smooth(0, 2.4, t);
    const scoreP = smooth(2.4, 4.4, t);
    const updateP = smooth(4.4, 7.2, t);
    const growP = smooth(7.2, 11, t);
    const klDamp = 1 / (1 + beta * 28); // β anchors πθ to πref: bigger β, smaller shift
    const lenN = sigmoid((u - 0.6) * 6.5); // emergent reasoning length, 0..1
    const tokens = Math.round(400 + 3800 * lenN);

    /* Rewards improve with training (winners improve most); mean/std/A
     * are recomputed from the live group every frame — that IS GRPO. */
    const rewards = Array.from({ length: G }, (_, i) => {
      const base = 0.55 + spread * (Z[i] ?? 0) * 0.3;
      const lift = 0.22 * growP * (0.35 + 0.65 * sigmoid((Z[i] ?? 0) * 2));
      return clamp(base + lift, 0.02, 0.98);
    });
    const mean = rewards.reduce((s, v) => s + v, 0) / G;
    const std = Math.max(1e-6, Math.sqrt(rewards.reduce((s, v) => s + (v - mean) ** 2, 0) / G));
    const adv = rewards.map((r) => (r - mean) / std);

    const nodes: SceneNode[] = [
      texLabel("title", -7.8, 4.18, "\\text{DeepSeek-R1 · GRPO}", COLORS.yellow, 23),
      texLabel("cite", 3.9, 4.18, "\\text{DeepSeek-AI 2025 · arXiv:2501.12948}", COLORS.muted, 15),
      texLabel(
        "eq",
        -7.8,
        3.6,
        `\\hat{A}_i = \\frac{r_i - \\mathrm{mean}(r)}{\\mathrm{std}(r)},\\quad G=${G},\\ \\beta=${fmt(beta, 3)}\\ \\text{— baseline is the group, no critic}`,
        COLORS.fg,
        17,
      ),
    ];

    /* Prompt + old policy that samples the group. */
    const laneTop = 2.72;
    const laneBot = -2.3;
    const laneY = (i: number): number => laneTop - (i * (laneTop - laneBot)) / Math.max(1, G - 1);
    nodes.push(
      rect({
        id: "prompt",
        kind: "rect",
        layer: "static",
        at: [-7.28, 0.2],
        width: 1.24,
        height: 1.7,
        style: { fill: COLORS.blue, stroke: COLORS.blue, width: 1.5, opacity: 0.22 },
      }),
      texC("prompt-label", -7.28, 0.52, "\\text{prompt } q", COLORS.fg, 16),
      texC("policy-label", -7.28, -0.05, "\\pi_{\\theta_{\\mathrm{old}}}", COLORS.blue, 16),
      texC("sample-label", -7.28, -0.52, `\\text{sample } G=${G}`, COLORS.muted, 14),
    );

    /* Sampled solution paths. Length grows with training; after scoring,
     * colour = advantage sign; after the update, winners thicken/shift
     * up, losers fade/shift down, tethered to the πref ghost by β. */
    const x0 = -6.58;
    const endX = -3.75 + 1.85 * lenN;
    const rewardX = (r: number): number => -1.28 + r * 1.55;
    for (let i = 0; i < G; i++) {
      const a = adv[i] ?? 0;
      const y = laneY(i);
      const w = WIGGLE[i] ?? { freq: 3, phase: 0, amp: 0.08 };
      const draw = clamp01(sampleP * 1.35 - (i / G) * 0.35);
      const shift = a * 0.13 * klDamp * updateP;
      const path = (dy: number): Vec2[] =>
        Array.from({ length: 27 }, (_, s) => {
          const f = (s / 26) * draw;
          const wig = Math.sin(f * w.freq * Math.PI * 2 + w.phase) * w.amp * Math.sin(f * Math.PI);
          return [x0 + (endX - x0) * f, y + wig + dy * f] as const;
        });
      const good = a >= 0;
      const color = scoreP < 0.5 ? COLORS.blue : good ? COLORS.green : COLORS.red;
      if (updateP > 0.03 && beta > 0.001) {
        nodes.push({
          id: `ref-${i}`,
          kind: "plot",
          points: path(0),
          style: { stroke: COLORS.muted, width: 1.2, dash: [3, 5], opacity: 0.35 * updateP },
        });
      }
      nodes.push({
        id: `path-${i}`,
        kind: "plot",
        points: path(shift),
        style: {
          stroke: color,
          width: 1.7 + Math.max(0, a) * 1.6 * updateP,
          opacity: (0.35 + 0.65 * draw) * (good ? 1 : 1 - 0.55 * updateP),
        },
      });
      if (scoreP > 0.03) {
        const rx = rewardX(rewards[i] ?? 0);
        nodes.push(
          {
            id: `score-line-${i}`,
            kind: "line",
            from: [endX, y + shift],
            to: [rx, y + shift],
            style: { stroke: color, width: 1.2, dash: [2, 4], opacity: 0.65 * scoreP },
          },
          {
            id: `reward-${i}`,
            kind: "point",
            at: [rx, y + shift],
            radius: 4.5 + Math.abs(a) * 2.2 * scoreP,
            style: { fill: color, opacity: scoreP },
          },
          textC(`adv-sign-${i}`, rx + 0.24, y + shift + 0.02, good ? "+" : "−", color, 17),
        );
      }
    }
    /* Group-mean line: the baseline that replaces the critic. */
    if (scoreP > 0.03) {
      const mx = rewardX(mean);
      nodes.push(
        {
          id: "mean-line",
          kind: "line",
          from: [mx, laneTop + 0.42],
          to: [mx, laneBot - 0.42],
          style: { stroke: COLORS.yellow, width: 2.2, dash: [7, 5], opacity: scoreP },
        },
        texC("mean-label", mx, laneTop + 0.72, `\\mathrm{mean}(r)=${fmt(mean)}`, COLORS.yellow, 15),
        texC(
          "reward-axis",
          rewardX(0.5),
          laneBot - 0.72,
          "\\text{reward } r_i\\ (0\\to1)",
          COLORS.muted,
          14,
        ),
        texC(
          "no-critic",
          -4.9,
          laneBot - 0.72,
          "\\text{no value network / critic}",
          COLORS.muted,
          14,
        ),
      );
    }
    if (updateP > 0.03) {
      nodes.push(
        texC(
          "kl-label",
          -4.9,
          laneTop + 0.72,
          `\\pi_\\theta \\text{ shifts toward } \\hat{A}_i>0,\\ \\beta D_{\\mathrm{KL}}[\\pi_\\theta\\|\\pi_{\\mathrm{ref}}]\\ \\text{tethers it}`,
          COLORS.purple,
          14,
        ),
      );
    }

    /* Right-top: training curves — reward climbs, length emerges. */
    const CX0 = 1.35;
    const CX1 = 7.65;
    const CY0 = 1.05;
    const CY1 = 3.3;
    const curveX = (f: number): number => CX0 + f * (CX1 - CX0);
    const curveY = (v: number): number => CY0 + v * (CY1 - CY0);
    const rewardAt = (f: number): number =>
      0.22 + 0.66 * sigmoid((f / (1 + beta * 2.5) - 0.42) * 5.5);
    const lengthAt = (f: number): number => 0.08 + 0.84 * sigmoid((f - 0.6) * 6.5);
    const revealed = (fn: (f: number) => number): Vec2[] =>
      Array.from({ length: 61 }, (_, s) => {
        const f = (s / 60) * Math.max(u, 0.001);
        return [curveX(f), curveY(fn(f))] as const;
      });
    nodes.push(
      rect({
        id: "curve-panel",
        kind: "rect",
        layer: "static",
        at: [(CX0 + CX1) / 2, (CY0 + CY1) / 2],
        width: CX1 - CX0 + 0.3,
        height: CY1 - CY0 + 0.55,
        style: { stroke: COLORS.muted, width: 1, opacity: 0.5 },
      }),
      {
        id: "curve-axes",
        kind: "axes",
        layer: "static",
        bounds: { xMin: CX0, xMax: CX1, yMin: CY0, yMax: CY1 },
        xLabel: "RL steps",
        yLabel: "",
        grid: false,
      },
      {
        id: "reward-curve",
        kind: "plot",
        points: revealed(rewardAt),
        style: { stroke: COLORS.green, width: 3 },
      },
      {
        id: "length-curve",
        kind: "plot",
        points: revealed(lengthAt),
        style: { stroke: COLORS.purple, width: 2.5, dash: [6, 4] },
      },
      {
        id: "reward-now",
        kind: "point",
        at: [curveX(u), curveY(rewardAt(u))],
        radius: 5,
        style: { fill: COLORS.green },
      },
      {
        id: "length-now",
        kind: "point",
        at: [curveX(u), curveY(lengthAt(u))],
        radius: 5,
        style: { fill: COLORS.purple },
      },
      texLabel("reward-legend", CX0 + 0.12, CY1 - 0.08, "\\text{mean reward}", COLORS.green, 15),
      texLabel(
        "length-legend",
        CX0 + 0.12,
        CY1 - 0.46,
        "\\text{response length}",
        COLORS.purple,
        15,
      ),
      texC(
        "tokens",
        (CX0 + CX1) / 2,
        CY0 - 0.42,
        `\\text{reasoning length} \\approx ${tokens}\\ \\text{tokens}`,
        COLORS.purple,
        15,
      ),
    );
    if (u > 0.66) {
      const ax = curveX(0.66);
      nodes.push(
        {
          id: "aha-line",
          kind: "line",
          from: [ax, CY0],
          to: [ax, CY1],
          style: {
            stroke: COLORS.yellow,
            width: 1.6,
            dash: [5, 5],
            opacity: smooth(0.66, 0.74, u),
          },
        },
        texC("aha", ax + 0.95, CY1 - 0.85, "\\text{``aha moment''}", COLORS.yellow, 16),
        texC(
          "aha-sub",
          ax + 0.95,
          CY1 - 1.22,
          "\\text{self-verification emerges}",
          COLORS.yellow,
          13,
        ),
      );
    }

    /* Right-bottom: per-sample advantages as diverging bars. */
    const BX = 4.5; // zero line
    const BY0 = -0.55;
    const rowH = Math.min(0.34, 2.7 / G);
    nodes.push(
      rect({
        id: "adv-panel",
        kind: "rect",
        layer: "static",
        at: [4.5, -2.05],
        width: 6.6,
        height: 3.3,
        style: { stroke: COLORS.muted, width: 1, opacity: 0.5 },
      }),
      texLabel(
        "adv-title",
        1.35,
        -0.62,
        "\\text{advantages } \\hat{A}_i\\ \\text{(group-relative)}",
        COLORS.fg,
        16,
      ),
      {
        id: "adv-zero",
        kind: "line",
        from: [BX, BY0 - 0.25],
        to: [BX, BY0 - G * rowH - 0.1],
        style: { stroke: COLORS.muted, width: 1.4, dash: [4, 4] },
      },
    );
    for (let i = 0; i < G; i++) {
      const a = adv[i] ?? 0;
      const wdt = clamp(Math.abs(a) * 1.25, 0.04, 2.7) * scoreP;
      const y = BY0 - 0.42 - i * rowH;
      nodes.push(
        rect({
          id: `adv-bar-${i}`,
          kind: "rect",
          at: [BX + (a >= 0 ? wdt / 2 : -wdt / 2), y],
          width: Math.max(0.03, wdt),
          height: rowH * 0.68,
          style: { fill: a >= 0 ? COLORS.green : COLORS.red, opacity: 0.25 + 0.65 * scoreP },
        }),
        texC(`adv-name-${i}`, 1.75, y + 0.02, `o_{${i + 1}}`, COLORS.muted, 13),
      );
      if (scoreP > 0.5) {
        nodes.push(
          texC(
            `adv-val-${i}`,
            BX + (a >= 0 ? wdt + 0.42 : -wdt - 0.42),
            y + 0.02,
            `${a >= 0 ? "+" : ""}${fmt(a)}`,
            a >= 0 ? COLORS.green : COLORS.red,
            13,
          ),
        );
      }
    }

    /* Phase caption along the bottom-left. */
    const caption =
      t < 2.4
        ? `\\text{1 · sample } G=${G} \\text{ responses to one prompt from } \\pi_{\\theta_{\\mathrm{old}}}`
        : t < 4.4
          ? "\\text{2 · score each; advantage = reward vs the group mean (no critic)}"
          : t < 7.2
            ? "\\text{3 · update } \\pi_\\theta \\text{ toward above-mean paths, KL-tethered to } \\pi_{\\mathrm{ref}}"
            : "\\text{4 · repeat: reasoning lengthens, self-checking emerges — ``aha moment''}";
    nodes.push(
      texLabel("caption", -7.8, -3.62, caption, COLORS.yellow, 17),
      texLabel(
        "foot",
        -7.8,
        -4.16,
        "\\text{R1-Zero: pure RL, no SFT cold start · verifiable rewards (answer/format)}",
        COLORS.muted,
        14,
      ),
    );

    return baseScene(
      "paper-deepseek-r1",
      "DeepSeek-R1 / GRPO (2025)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      nodes,
    );
  },
});
