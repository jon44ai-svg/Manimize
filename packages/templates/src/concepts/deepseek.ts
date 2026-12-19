/* oxlint-disable max-lines -- 10 concept templates in one owned file, like paper-*.ts exemptions */
import type { ParamDef, SceneNode, Vec2 } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num, type Template } from "../types.js";

/** One paper concept, visualized as an original template (stream D).
 *  `title`/`concept` are per-concept; paper identity rides along so a
 *  registry/UI can group without a separate paper lookup. */
export interface ConceptViz {
  readonly id: string;
  readonly paperId: string;
  readonly arxiv: string;
  readonly title: string;
  readonly concept: string;
  readonly explanation: string;
  readonly citation: string;
  readonly template: Template;
}

/* Compact scene primitives shared with wan.ts (same stream, DRY).
 * Coordinates are world units in the fixed [-8,8]x[-4.5,4.5] frame. */
type Box = readonly [number, number, number, number];
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, f: number): number => a + (b - a) * f;
export const sig = (x: number): number => 1 / (1 + Math.exp(-x));
export const ramp = (u: number, a: number, b: number): number => {
  const f = clamp01((u - a) / (b - a));
  return f * f * (3 - 2 * f);
};
export const box = (id: string, [x, y, w, h]: Box, fill: string, op = 0.85): SceneNode => ({
  id,
  kind: "rect",
  at: [x, y],
  width: w,
  height: h,
  style: { fill, opacity: op },
});
export const edge = (id: string, [x, y, w, h]: Box, color: string, op = 0.55): SceneNode => ({
  id,
  kind: "rect",
  at: [x, y],
  width: w,
  height: h,
  style: { stroke: color, opacity: op },
});
export const line = (
  id: string,
  from: Vec2,
  to: Vec2,
  color: string,
  w = 2,
  dash?: readonly number[],
): SceneNode => ({
  id,
  kind: "line",
  from,
  to,
  style: { stroke: color, width: w, ...(dash ? { dash } : {}) },
});
export const plot = (
  id: string,
  points: readonly Vec2[],
  color: string,
  w = 2.5,
  dash?: readonly number[],
): SceneNode => ({
  id,
  kind: "plot",
  points,
  style: { stroke: color, width: w, ...(dash ? { dash } : {}) },
});
export const dot = (id: string, at: Vec2, r: number, fill: string, op = 1): SceneNode => ({
  id,
  kind: "point",
  at,
  radius: r,
  style: { fill, opacity: op },
});
export const ring = (id: string, at: Vec2, r: number, color: string, w = 2): SceneNode => ({
  id,
  kind: "circle",
  center: at,
  radius: r,
  style: { stroke: color, width: w },
});
export const tex = (id: string, at: Vec2, s: string, color: string, size = 16): SceneNode => ({
  id,
  kind: "tex",
  at,
  tex: s,
  align: "center",
  style: { fill: color, fontSize: size },
});
export const txt = (id: string, at: Vec2, s: string, color: string, size = 15): SceneNode => ({
  id,
  kind: "text",
  at,
  text: s,
  align: "center",
  style: { fill: color, fontSize: size },
});
/** Sample fn(f in 0..1)->value in 0..1 into a revealed polyline. */
export const curve = (fn: (f: number) => number, [x0, x1, y0, y1]: Box, reveal = 1): Vec2[] =>
  Array.from({ length: 41 }, (_, i) => {
    const f = (i / 40) * Math.max(reveal, 0.001);
    return [lerp(x0, x1, f), lerp(y0, y1, clamp01(fn(f)))] as const;
  });

interface VizSpec {
  readonly slug: string;
  readonly concept: string;
  readonly explanation: string;
  readonly citation: string;
  readonly params: readonly ParamDef[];
  readonly tex: (v: number, p: Record<string, number>) => readonly string[];
  readonly draw: (v: number, u: number, p: Record<string, number>) => SceneNode[];
}
interface PaperRef {
  readonly paperId: string;
  readonly arxiv: string;
  readonly prefix: string;
  readonly label: string;
}
const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 10;

/** Factory: one spec -> ConceptViz whose template is defineTemplate-built,
 *  framed with concept title + section/page/arXiv citation. `v` is the
 *  first slider's resolved value, `u` is timeline progress 0..1. */
export const makeViz =
  (paper: PaperRef) =>
  (spec: VizSpec): ConceptViz => {
    const id = `${paper.prefix}-${spec.slug}`;
    const title = `${spec.concept} · ${paper.label}`;
    const first = spec.params[0];
    const value = (p: Record<string, number>): number => (first ? num(p, first.key) : 0);
    const template = defineTemplate({
      id,
      title,
      description: `${spec.explanation} (${paper.label}, arXiv:${paper.arxiv}, ${spec.citation})`,
      params: spec.params,
      duration: DURATION,
      texLabels: (p) => spec.tex(value(p), p),
      build: (p, t) =>
        baseScene(id, title, BOUNDS, DURATION, true, spec.params, [
          texLabel("title", -7.8, 4.12, `\\text{${spec.concept}}`, COLORS.yellow, 21),
          tex(
            "cite",
            [5.1, 4.12],
            `\\text{${spec.citation} · arXiv:${paper.arxiv}}`,
            COLORS.muted,
            13,
          ),
          ...spec.draw(value(p), t / DURATION, p),
        ]),
    });
    return {
      id,
      paperId: paper.paperId,
      arxiv: paper.arxiv,
      title,
      concept: spec.concept,
      explanation: spec.explanation,
      citation: spec.citation,
      template,
    };
  };

const viz = makeViz({
  paperId: "deepseek-r1",
  arxiv: "2501.12948",
  prefix: "concept-deepseek",
  label: "DeepSeek-R1",
});
const REWARDS = [
  0.92, 0.35, 0.78, 0.12, 0.64, 0.48, 0.85, 0.27, 0.71, 0.55, 0.05, 0.88, 0.42, 0.66, 0.31, 0.59,
];
const slider = (
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  def: number,
): ParamDef[] => [{ key, label, min, max, step, default: def }];

export const deepseekConcepts: readonly ConceptViz[] = [
  viz({
    slug: "grpo-advantage",
    concept: "Group-relative advantage, no critic",
    citation: "§2.1, p. 3",
    explanation:
      "Each response's advantage is its reward's z-score within the sampled group, so the group mean replaces a learned value network.",
    params: slider("group", "Group size G", 4, 16, 1, 8),
    tex: (v) => [
      `\\hat{A}_i=\\frac{r_i-\\mathrm{mean}(r_1..r_{${Math.round(v)}})}{\\mathrm{std}(r_1..r_{${Math.round(v)}})}`,
    ],
    draw: (v, u) => {
      const g = Math.round(v),
        r = REWARDS.slice(0, g),
        mean = r.reduce((s, x) => s + x, 0) / g;
      const std = Math.sqrt(r.reduce((s, x) => s + (x - mean) ** 2, 0) / g),
        reveal = Math.max(ramp(u, 0.05, 0.45), 0.02);
      return [
        line("mean", [-6 + mean * 12, 2.2], [-6 + mean * 12, 3.3], COLORS.yellow, 2, [6, 4]),
        tex("mean-l", [-6 + mean * 12, 3.55], `\\mathrm{mean}(r)=${fmt(mean)}`, COLORS.yellow, 14),
        ...r.map((x, i) =>
          dot(`r${i}`, [-6 + x * 12, 2.75], 6, x >= mean ? COLORS.green : COLORS.red),
        ),
        line("zero", [0, 1.7], [0, -3.4], COLORS.muted, 1.5, [4, 4]),
        ...r.flatMap((x, i) => {
          const a = (x - mean) / std,
            y = 1.35 - i * (4.4 / g),
            w = Math.abs(a) * 2.2 * reveal;
          return [
            box(
              `a${i}`,
              [a >= 0 ? w / 2 : -w / 2, y, Math.max(w, 0.03), 3.4 / g],
              a >= 0 ? COLORS.green : COLORS.red,
            ),
            tex(`al${i}`, [-3.4, y], `o_{${i + 1}}`, COLORS.muted, 13),
            tex(
              `av${i}`,
              [a >= 0 ? w + 0.55 : -w - 0.55, y],
              `${a >= 0 ? "+" : ""}${fmt(a)}`,
              a >= 0 ? COLORS.green : COLORS.red,
              13,
            ),
          ];
        }),
        tex(
          "foot",
          [0, -3.95],
          "\\text{baseline = the group itself; no value network is trained}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "rule-rewards",
    concept: "Verifiable rule rewards, no neural reward model",
    citation: "§2.2, pp. 3-4",
    explanation:
      "Accuracy is checked by rules (boxed answer, compiler tests) plus a format reward for think/answer tags, avoiding reward-model hacking.",
    params: slider("formatWeight", "Format reward weight", 0, 1, 0.05, 0.5),
    tex: (v) => [
      `R_{\\mathrm{rule}}=R_{\\mathrm{acc}}+${fmt(v)}\\,R_{\\mathrm{format}}\\quad\\text{(paper: equal weights)}`,
    ],
    draw: (v, u) => {
      const cells = Array.from({ length: 12 }, (_, i) => ({
        acc: i % 3 !== 2,
        fmtOk: i % 4 !== 3,
      }));
      return [
        ...cells.flatMap((c, i) => {
          const x = -6.3 + (i % 4) * 3.3,
            y = 2.4 - Math.floor(i / 4) * 2.1;
          const total = (c.acc ? 1 : 0) + v * (c.fmtOk ? 1 : 0),
            col = c.acc ? COLORS.green : COLORS.red;
          return [
            edge(`c${i}`, [x, y, 2.9, 1.7], col, 0.8),
            box(
              `b${i}`,
              [
                x - 1.1,
                y - 0.55 + (total / 2) * 0.55 * ramp(u, 0, 0.4),
                0.45,
                Math.max(total * 0.55, 0.04),
              ],
              col,
            ),
            txt(`t${i}`, [x + 0.35, y + 0.35], c.acc ? "answer ✓" : "answer ✗", col, 15),
            txt(
              `f${i}`,
              [x + 0.35, y - 0.25],
              c.fmtOk ? "<think> ✓" : "<think> ✗",
              c.fmtOk ? COLORS.blue : COLORS.orange,
              15,
            ),
            tex(`s${i}`, [x + 0.35, y - 0.72], `R=${fmt(total)}`, COLORS.fg, 14),
          ];
        }),
        tex(
          "foot",
          [0, -3.95],
          "\\text{deterministic verifier} \\Rightarrow \\text{no neural RM to hack or retrain}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "aha-moment",
    concept: "Emergent length and the aha moment",
    citation: "§2.3, pp. 4-5, Fig. 1",
    explanation:
      "Pure RL makes responses grow from hundreds to thousands of tokens and self-reflection ('wait, reevaluate') emerges untaught.",
    params: slider("steps", "RL training steps", 0, 10400, 100, 6000),
    tex: (v) => [
      `\\text{step } ${Math.round(v)}:\\ \\text{AIME pass@1 } 15.6\\%\\to77.9\\%,\\ \\text{length grows on its own}`,
    ],
    draw: (v, u) => {
      const f = v / 10400,
        acc = (x: number): number => 0.156 + 0.623 * sig((x - 0.45) * 6);
      const len = (x: number): number => 0.04 + 0.9 * sig((x - 0.55) * 5);
      return [
        edge("panel", [0, 0.2, 13.6, 6.2], COLORS.muted),
        plot("acc", curve(acc, [-6.4, 6.4, -2.6, 3], u), COLORS.green, 3),
        plot("len", curve(len, [-6.4, 6.4, -2.6, 3], u), COLORS.purple, 3, [7, 5]),
        line(
          "now",
          [lerp(-6.4, 6.4, f), -2.6],
          [lerp(-6.4, 6.4, f), 3],
          COLORS.yellow,
          1.5,
          [5, 5],
        ),
        dot("acc-now", [lerp(-6.4, 6.4, f), lerp(-2.6, 3, acc(f))], 6, COLORS.green),
        dot("len-now", [lerp(-6.4, 6.4, f), lerp(-2.6, 3, len(f))], 6, COLORS.purple),
        tex(
          "acc-l",
          [-4.6, 2.75],
          `\\text{AIME pass@1} \\approx ${fmt(acc(f) * 100, 1)}\\%`,
          COLORS.green,
          15,
        ),
        tex(
          "len-l",
          [3.9, -2.25],
          `\\text{length} \\approx ${Math.round(len(f) * 11000)}\\ \\text{tokens}`,
          COLORS.purple,
          15,
        ),
        ...(f > 0.45
          ? [
              tex(
                "wait",
                [lerp(-6.4, 6.4, f) + 1.5, 1.6],
                "\\text{``Wait. Let me reevaluate...''}",
                COLORS.yellow,
                15,
              ),
            ]
          : []),
        tex(
          "foot",
          [0, -3.7],
          "\\text{no one taught reflection; the incentive alone produced it}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "multi-stage-pipeline",
    concept: "Cold start, then alternating SFT and RL",
    citation: "§3, p. 6, Fig. 2",
    explanation:
      "R1 fixes R1-Zero's readability with cold-start SFT, RL, rejection-sampling SFT, then a second RL for helpfulness and safety.",
    params: slider("stage", "Pipeline stage", 0, 4, 1, 2),
    tex: () => [
      "\\text{cold-start SFT}\\to\\text{RL}\\to\\text{rejection+SFT}\\to\\text{RL}\\to\\text{R1}",
    ],
    draw: (v, u) => {
      const stages = [
        "cold-start\nSFT",
        "RL\nrule + language",
        "rejection\nsampling + SFT",
        "RL\nhelpful + safe",
        "DeepSeek-\nR1",
      ];
      const cur = Math.round(v);
      return [
        ...stages.flatMap((s, i) => {
          const x = -6 + i * 3,
            on = i === cur,
            done = i < cur;
          return [
            box(
              `s${i}`,
              [x, 0.6, 2.6, 2.2 + (on ? 0.35 * ramp(u, 0, 0.5) : 0)],
              on ? COLORS.yellow : done ? COLORS.green : COLORS.blue,
              on ? 0.9 : 0.35,
            ),
            ...s
              .split("\n")
              .map((ln, j) =>
                txt(`sl${i}-${j}`, [x, 1.05 - j * 0.55], ln, on ? "#11131a" : COLORS.fg, 15),
              ),
            ...(i < 4 ? [line(`ar${i}`, [x + 1.35, 0.6], [x + 1.65, 0.6], COLORS.fg, 3)] : []),
          ];
        }),
        tex(
          "dev",
          [-6 + cur * 3, -1.35],
          cur === 4 ? "\\text{final model}" : `\\text{checkpoint Dev-${cur + 1}}`,
          COLORS.yellow,
          15,
        ),
        tex(
          "why",
          [0, -2.5],
          "\\text{SFT teaches readability; RL discovers reasoning SFT cannot show}",
          COLORS.muted,
          15,
        ),
        tex(
          "foot",
          [0, -3.6],
          "\\text{R1-Zero skipped stage 1: strong reasoning, poor readability, language mixing}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "language-consistency",
    concept: "Language-consistency reward",
    citation: "§3.2.1, pp. 7-8",
    explanation:
      "Rewarding the fraction of chain-of-thought words in the target language cures English/Chinese mixing at a slight performance cost.",
    params: slider("lcWeight", "Language reward weight", 0, 1, 0.05, 0.5),
    tex: (v) => [
      `R_{\\mathrm{language}}=\\frac{\\mathrm{Num}(\\mathrm{Words}_{\\mathrm{target}})}{\\mathrm{Num}(\\mathrm{Words})},\\ w=${fmt(v)}`,
    ],
    draw: (v, u) => {
      const frac = 0.42 + 0.55 * v,
        n = 28,
        target = Math.round(frac * n * ramp(u, 0, 0.5));
      return [
        ...Array.from({ length: n }, (_, i) => {
          const x = -6.75 + (i % 14) * 1.04,
            y = 2.2 - Math.floor(i / 14) * 1.1;
          const isTarget = (i * 7) % n < target;
          return box(`w${i}`, [x, y, 0.88, 0.72], isTarget ? COLORS.blue : COLORS.orange, 0.85);
        }),
        tex("leg-t", [-4.5, 3.25], "\\text{target-language words}", COLORS.blue, 14),
        tex("leg-o", [3.5, 3.25], "\\text{mixed-in words}", COLORS.orange, 14),
        box("bar", [-6.75 + frac * 6.75, -0.6, frac * 13.5, 0.55], COLORS.blue),
        edge("bar-edge", [0, -0.6, 13.5, 0.55], COLORS.muted),
        tex("frac", [0, -1.45], `R_{\\mathrm{language}} \\approx ${fmt(frac)}`, COLORS.fg, 16),
        plot(
          "perf",
          curve((f) => 0.92 - 0.1 * f, [-6.4, 6.4, -3.3, -2.1]),
          COLORS.red,
          2.5,
          [6, 5],
        ),
        dot("perf-now", [lerp(-6.4, 6.4, v), lerp(-3.3, -2.1, 0.92 - 0.1 * v)], 5, COLORS.red),
        tex(
          "trade",
          [3.6, -2.35],
          "\\text{readability up, benchmark slightly down (ablation B.6)}",
          COLORS.muted,
          13,
        ),
      ];
    },
  }),
  viz({
    slug: "rejection-sampling",
    concept: "Rejection sampling builds the 800k SFT set",
    citation: "§B.3.3, p. 26",
    explanation:
      "Sample many trajectories per prompt, keep only verified-correct, readable ones: about 600k reasoning plus 200k non-reasoning samples.",
    params: slider("samples", "Samples per prompt", 1, 16, 1, 8),
    tex: (v) => [
      `\\text{keep } \\{o_i: \\mathrm{verified}(o_i)\\} \\text{ from } ${Math.round(v)} \\text{ samples/prompt}`,
    ],
    draw: (v, u) => {
      const k = Math.round(v),
        ok = (i: number): boolean => (i * 5 + 2) % 9 < 5;
      const kept = Array.from({ length: k }, (_, i) => ok(i)).filter(Boolean).length;
      return [
        box("prompt", [-6.6, 0.4, 1.9, 2.4], COLORS.blue, 0.5),
        txt("prompt-l", [-6.6, 0.4], "prompt", COLORS.fg, 15),
        ...Array.from({ length: k }, (_, i) => {
          const y = k === 1 ? 0.4 : lerp(3, -2.2, i / (k - 1));
          return line(
            `p${i}`,
            [-5.6, 0.4],
            [1.2, y],
            ok(i) ? COLORS.green : COLORS.red,
            ok(i) ? 2.5 : 1.5,
            ok(i) ? undefined : [4, 5],
          );
        }),
        ...Array.from({ length: k }, (_, i) => {
          const y = k === 1 ? 0.4 : lerp(3, -2.2, i / (k - 1));
          return txt(
            `v${i}`,
            [1.65, y],
            ok(i) ? "✓ keep" : "✗ drop",
            ok(i) ? COLORS.green : COLORS.red,
            14,
          );
        }),
        box("data", [5.2, 0.4, 3.6, 3.4 * ramp(u, 0.1, 0.6) + 0.4], COLORS.green, 0.35),
        tex("data-l", [5.2, 1.15], "\\text{SFT data}", COLORS.fg, 16),
        tex("data-n", [5.2, 0.35], "\\approx 800\\mathrm{k}", COLORS.green, 18),
        tex("kept", [5.2, -0.5], `\\text{kept here: } ${kept}/${k}`, COLORS.muted, 14),
        tex(
          "foot",
          [0, -3.8],
          "\\text{also filtered: mixed language, long paragraphs, code blocks}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "distillation",
    concept: "Distilling R1 into small students",
    citation: "§F, pp. 60-61, Table 15",
    explanation:
      "SFT on R1's 800k trajectories transfers reasoning to 1.5B-70B open models, beating RL-from-scratch at small scale.",
    params: slider("studentB", "Student size (B params)", 1.5, 70, 0.5, 14),
    tex: (v) => [
      `\\text{student } ${fmt(v, 1)}\\mathrm{B}:\\ \\text{SFT on teacher trajectories, no RL stage}`,
    ],
    draw: (v, u) => {
      const pts: readonly (readonly [number, number, string])[] = [
        [1.5, 28.9, "Qwen-1.5B"],
        [7, 55.5, "7B"],
        [14, 69.7, "14B"],
        [32, 72.6, "Qwen-32B"],
        [70, 70, "Llama-70B"],
      ];
      const xOf = (b: number): number =>
        lerp(-6.2, 6.2, (Math.log(b) - Math.log(1.5)) / (Math.log(70) - Math.log(1.5)));
      const yOf = (a: number): number => lerp(-2.7, 3, a / 85);
      const interp = (b: number): number => {
        const fallback: readonly [number, number, string] = [70, 70, "Llama-70B"];
        const hi = pts.find((p) => p[0] >= b) ?? fallback;
        const lo = [...pts].reverse().find((p) => p[0] <= b) ?? fallback;
        return lo[0] === hi[0]
          ? lo[1]
          : lerp(
              lo[1],
              hi[1],
              (Math.log(b) - Math.log(lo[0])) / (Math.log(hi[0]) - Math.log(lo[0])),
            );
      };
      return [
        edge("panel", [0, 0.15, 13.6, 6.3], COLORS.muted),
        line("teacher", [-6.4, yOf(79.8)], [6.4, yOf(79.8)], COLORS.yellow, 2, [7, 5]),
        tex(
          "teacher-l",
          [4.2, yOf(79.8) + 0.35],
          "\\text{teacher R1: AIME } 79.8",
          COLORS.yellow,
          14,
        ),
        plot(
          "students",
          pts.map((p) => [xOf(p[0]), yOf(p[1])] as const),
          COLORS.green,
          3,
        ),
        ...pts.flatMap((p, i) => [
          dot(`d${i}`, [xOf(p[0]), yOf(p[1])], 6, COLORS.green, ramp(u, i * 0.12, i * 0.12 + 0.3)),
          tex(`dl${i}`, [xOf(p[0]), yOf(p[1]) - 0.5], `\\text{${p[2]} ${p[1]}}`, COLORS.muted, 12),
        ]),
        dot("now", [xOf(v), yOf(interp(v))], 8, COLORS.pink),
        tex(
          "now-l",
          [xOf(v), yOf(interp(v)) + 0.55],
          `\\approx ${fmt(interp(v), 1)}`,
          COLORS.pink,
          15,
        ),
        tex(
          "foot",
          [0, -3.75],
          "\\text{AIME 2024 pass@1 vs student size (log scale)}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "reward-hacking",
    concept: "Reward hacking caps reward-model training",
    citation: "§B.5, p. 35; §3.2.2, p. 8",
    explanation:
      "A biased helpfulness reward model gets gamed: its score climbs while true reasoning performance falls, so preference RL runs only briefly.",
    params: slider("rmSteps", "Preference-RL steps", 0, 1700, 50, 900),
    tex: (v) => [
      `\\text{step } ${Math.round(v)}:\\ \\text{paper uses preference reward only in final 400 of 1700 steps}`,
    ],
    draw: (v, u) => {
      const f = v / 1700,
        rm = (x: number): number => 0.25 + 0.7 * sig((x - 0.3) * 5);
      const real = (x: number): number =>
        0.3 + 0.55 * sig((x - 0.25) * 6) - 0.5 * sig((x - 0.62) * 7);
      return [
        edge("panel", [0, 0.2, 13.6, 6.2], COLORS.muted),
        box("hack", [lerp(-6.4, 6.4, 0.72), 0.2, 12.8 * 0.28, 6.2], COLORS.red, 0.13),
        plot("rm", curve(rm, [-6.4, 6.4, -2.6, 3], u), COLORS.orange, 3),
        plot("real", curve(real, [-6.4, 6.4, -2.6, 3], u), COLORS.green, 3),
        line(
          "now",
          [lerp(-6.4, 6.4, f), -2.6],
          [lerp(-6.4, 6.4, f), 3],
          COLORS.yellow,
          1.5,
          [5, 5],
        ),
        dot("rm-now", [lerp(-6.4, 6.4, f), lerp(-2.6, 3, rm(f))], 6, COLORS.orange),
        dot("real-now", [lerp(-6.4, 6.4, f), lerp(-2.6, 3, real(f))], 6, COLORS.green),
        tex("rm-l", [-3.8, 2.7], "\\text{reward-model score}", COLORS.orange, 15),
        tex("real-l", [-3.8, -2.2], "\\text{true performance}", COLORS.green, 15),
        tex("hack-l", [4.6, 1.2], "\\text{hacking}", COLORS.red, 16),
        tex(
          "foot",
          [0, -3.7],
          "\\text{rule-based verifiers resist this; learned preferences do not}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "self-consistency",
    concept: "Self-consistency: majority vote over samples",
    citation: "§2.3, p. 5; §E, p. 60",
    explanation:
      "Voting over many sampled chains lifts AIME from 79.8 pass@1 to 86.7, complementing one long chain (pass@64 reaches 90.0).",
    params: slider("samples", "Samples k", 1, 64, 1, 16),
    tex: (v) => [
      `\\mathrm{cons@}${Math.round(v)}:\\ \\text{majority answer among } ${Math.round(v)} \\text{ chains}`,
    ],
    draw: (v, u) => {
      const k = Math.round(v),
        shares = [0.55, 0.2, 0.15, 0.1];
      const counts = shares.map((s) => Math.max(k > 1 ? 1 : 0, Math.round(s * k)));
      const acc = 79.8 + 6.9 * (1 - Math.exp(-k / 18));
      return [
        ...counts.flatMap((c, i) => {
          const x = -5.4 + i * 3.2,
            h = 0.3 + (c / Math.max(k, 1)) * 5.4 * ramp(u, 0, 0.45);
          return [
            box(
              `bar${i}`,
              [x, -2.4 + h / 2, 2.2, h],
              i === 0 ? COLORS.green : COLORS.blue,
              i === 0 ? 0.9 : 0.45,
            ),
            tex(`cnt${i}`, [x, -2.4 + h + 0.4], `${c}`, COLORS.fg, 17),
            tex(`ans${i}`, [x, -3.05], `\\text{answer ${"ABCD"[i] ?? ""}}`, COLORS.muted, 14),
          ];
        }),
        tex("acc", [4.9, 2.6], `\\text{accuracy} \\approx ${fmt(acc, 1)}\\%`, COLORS.yellow, 17),
        tex(
          "base",
          [4.9, 1.85],
          "\\text{pass@1 } 79.8\\% \\to \\text{cons@64 } 86.7\\%",
          COLORS.muted,
          13,
        ),
        tex(
          "foot",
          [0, -3.9],
          "\\text{independent chains cannot backtrack; R1's long chain can — they compose}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
  viz({
    slug: "prm-mcts-limits",
    concept: "Why PRM and MCTS did not scale here",
    citation: "§G.2, pp. 63-64",
    explanation:
      "Process reward models need ill-defined step labels and invite hacking; MCTS over tokens explodes combinatorially and traps in local optima.",
    params: slider("branching", "Branching factor", 2, 8, 1, 4),
    tex: (v) => [
      `\\text{nodes at depth 4} = ${Math.round(v)}^4 = ${Math.round(v) ** 4}\\ \\text{(token space is far larger)}`,
    ],
    draw: (v, u) => {
      const b = Math.round(v);
      const levels = [0, 1, 2, 3, 4].map((l) => Math.min(b ** l, 18));
      return [
        ...levels.flatMap((n, l) =>
          Array.from({ length: n }, (_, i) => {
            const x = n === 1 ? -3.6 : lerp(-7, -0.2, i / (n - 1)),
              y = 2.9 - l * 1.35;
            return dot(
              `n${l}-${i}`,
              [x, y],
              l === 0 ? 8 : 5,
              l === 4 ? COLORS.red : COLORS.blue,
              ramp(u, l * 0.15, l * 0.15 + 0.3),
            );
          }),
        ),
        ...levels.map((n, l) =>
          tex(`lc${l}`, [0.7, 2.9 - l * 1.35], `${b ** l}`, COLORS.muted, 14),
        ),
        tex("prm", [4.6, 2.4], "\\text{PRM: what is a ``step''?}", COLORS.orange, 15),
        tex("prm2", [4.6, 1.7], "\\text{labels costly, hacking-prone}", COLORS.muted, 13),
        tex("mcts", [4.6, 0.6], "\\text{MCTS: value model guides}", COLORS.orange, 15),
        tex("mcts2", [4.6, -0.1], "\\text{every expansion; errors compound}", COLORS.muted, 13),
        tex("out", [4.6, -1.5], "\\text{outcome RL won instead}", COLORS.green, 15),
        tex(
          "foot",
          [0, -3.9],
          "\\text{reported as unsuccessful attempts, not impossibility proofs}",
          COLORS.muted,
          14,
        ),
      ];
    },
  }),
];
