import type { ParamDef, SceneNode } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num, type Template } from "../types.js";

/**
 * Attention Is All You Need (Vaswani et al., 2017), arXiv:1706.03762 —
 * 10 original concept visualizations plus the shared ConceptViz type
 * and scene helpers reused by scaling.ts. Toy embeddings/weights are
 * hand-chosen for legibility; no figures or text are copied.
 */
/** One visualizable paper concept + its interactive template (coordinator unifies). */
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
type Nodes = (v: number, u: number) => SceneNode[];
/** Positional concept spec; slug/id are derived from the concept name. */
export const defineConcept = (
  concept: string,
  explanation: string,
  citation: string,
  param: ParamDef,
  tex: (v: number) => string,
  nodes: Nodes,
) => ({ concept, explanation, citation, param, tex, nodes });
export type ConceptSpec = ReturnType<typeof defineConcept>;
const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 8;
/* Shared scene helpers (also used by scaling.ts). Panel: x -6.6..6.6, y -2.7..2.35. */
export const px = (x: number, x0: number, x1: number): number =>
  -6.6 + (13.2 * (x - x0)) / (x1 - x0);
export const py = (y: number, y0: number, y1: number): number =>
  -2.7 + (5.05 * (y - y0)) / (y1 - y0);
export const txt = (
  id: string,
  x: number,
  y: number,
  text: string,
  color: string = COLORS.fg,
  size = 13,
  align: "left" | "center" | "right" = "center",
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text,
  align,
  style: { fill: color, fontSize: size },
});
export const rect = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  opacity = 0.9,
  stroke?: string,
): SceneNode => ({
  id,
  kind: "rect",
  at: [x, y],
  width: w,
  height: h,
  style: { fill, opacity, ...(stroke ? { stroke, width: 1.5 } : {}) },
});
export const line = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2,
  opacity = 0.9,
  dash?: readonly number[],
): SceneNode => ({
  id,
  kind: "line",
  from: [x1, y1],
  to: [x2, y2],
  style: { stroke: color, width, opacity, ...(dash ? { dash } : {}) },
});
export const frame = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): SceneNode[] => [
  line(`${id}t`, x - w / 2, y + h / 2, x + w / 2, y + h / 2, color),
  line(`${id}b`, x - w / 2, y - h / 2, x + w / 2, y - h / 2, color),
  line(`${id}l`, x - w / 2, y - h / 2, x - w / 2, y + h / 2, color),
  line(`${id}r`, x + w / 2, y - h / 2, x + w / 2, y + h / 2, color),
];
export const box = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  color: string,
  opacity = 0.35,
): SceneNode[] => [
  rect(id, x, y, w, h, color, opacity, COLORS.muted),
  txt(`${id}-t`, x, y, label, COLORS.fg, 13),
];
export const dot = (id: string, x: number, y: number, color: string): SceneNode => ({
  id,
  kind: "point",
  at: [x, y],
  radius: 0.1,
  style: { fill: color },
});
export const panel = (xLabel: string, yLabel: string): SceneNode[] => [
  line("ax-x", -6.6, -2.7, 6.6, -2.7, COLORS.muted, 1.5),
  line("ax-y", -6.6, -2.7, -6.6, 2.35, COLORS.muted, 1.5),
  txt("ax-xl", 6.6, -3.1, xLabel, COLORS.muted, 12, "right"),
  txt("ax-yl", -6.6, 2.62, yLabel, COLORS.muted, 12, "left"),
];
export function curve(
  id: string,
  fn: (x: number) => number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  color: string,
  width = 2.5,
  dash?: readonly number[],
): SceneNode {
  const xEnd = x1 > x0 ? x1 : x0 + 0.01; // degenerate domain (e.g. reveal at u=0)
  const points: readonly [number, number][] = Array.from({ length: 65 }, (_, i) => {
    const x = x0 + ((xEnd - x0) * i) / 64;
    return [px(x, x0, xEnd), py(Math.min(y1, Math.max(y0, fn(x))), y0, y1)];
  });
  return { id, kind: "plot", points, style: { stroke: color, width, ...(dash ? { dash } : {}) } };
}
export const grid = (
  id: string,
  rows: readonly (readonly number[])[],
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): SceneNode[] =>
  rows.flatMap((row, i) =>
    row.map((v, j) =>
      rect(
        `${id}-${i}-${j}`,
        x + ((j + 0.5) * w) / row.length,
        y - ((i + 0.5) * h) / rows.length,
        w / row.length - 0.05,
        h / rows.length - 0.05,
        color,
        0.05 + 0.9 * Math.min(1, Math.max(0, v)),
      ),
    ),
  );
export const bars = (
  id: string,
  vals: readonly number[],
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  scale = 1,
): SceneNode[] => [
  line(`${id}-base`, x, y, x + w, y, COLORS.muted, 1),
  ...vals.map((v, i) => {
    const bh = Math.max(0.03, Math.abs(v) * h * scale);
    return rect(
      `${id}-${i}`,
      x + ((i + 0.5) * w) / vals.length,
      y + (v >= 0 ? bh / 2 : -bh / 2),
      w / vals.length - 0.14,
      bh,
      color,
      0.9,
    );
  }),
];
export const softmax = (xs: readonly number[]): number[] => {
  const m = Math.max(...xs);
  const e = xs.map((x) => Math.exp(x - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
};
export const slider = (
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  def: number,
): ParamDef => ({ key, label, min, max, step, default: def });
const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export function conceptList(
  paperId: string,
  arxiv: string,
  prefix: string,
  specs: readonly ConceptSpec[],
): readonly ConceptViz[] {
  return specs.map((spec) => {
    const id = `${prefix}-${slugify(spec.concept)}`;
    const template = defineTemplate({
      id,
      title: spec.concept,
      description: spec.explanation,
      params: [spec.param],
      duration: DURATION,
      loop: true,
      texLabels: (p) => [spec.tex(num(p, spec.param.key))],
      build: (p, t) => {
        const v = num(p, spec.param.key);
        return baseScene(
          id,
          spec.concept,
          BOUNDS,
          DURATION,
          true,
          [spec.param],
          [
            txt("title", -7.8, 4.15, spec.concept, COLORS.yellow, 18, "left"),
            texLabel("formula", -7.8, 3.5, spec.tex(v), COLORS.fg, 16),
            ...spec.nodes(v, t / DURATION),
            txt("cite", -7.8, -4.15, `${spec.citation} · arXiv:${arxiv}`, COLORS.muted, 12, "left"),
            txt(
              "readout",
              7.8,
              -4.15,
              `${spec.param.label} = ${fmt(v)}`,
              COLORS.muted,
              12,
              "right",
            ),
          ],
        );
      },
    });
    return {
      id,
      paperId,
      arxiv,
      title: spec.concept,
      concept: spec.concept,
      explanation: spec.explanation,
      citation: spec.citation,
      template,
    };
  });
}
const TOKENS = ["the", "cat", "sat", "on", "the", "mat", "softly", "now"];
export const attentionConcepts: readonly ConceptViz[] = conceptList(
  "paper-attention",
  "1706.03762",
  "concept-attention",
  [
    defineConcept(
      "Scaled dot-product attention",
      "Dividing query-key logits by sqrt(d_k) keeps softmax gradients alive as dimension grows.",
      "§3.2.1, p. 4",
      slider("logDk", "log2 d_k", 2, 8, 1, 6),
      (v) => `\\mathrm{softmax}(QK^{\\top}/\\sqrt{d_k})V,\\quad d_k=${2 ** v}`,
      (v, u) => {
        const base = [2.2, 1.4, 0.6, 0, -0.6];
        const s = Math.sqrt(2 ** v);
        const un = softmax(base.map((b) => (b * s) / 8));
        const sc = softmax(base);
        const i = Math.min(4, Math.floor(u * 5));
        return [
          txt("l1", -7.6, 1.5, "unscaled softmax(q·k)", COLORS.red, 13, "left"),
          ...bars("un", un, -4.5, 0.55, 9, 1.7, COLORS.red),
          txt("l2", -7.6, -0.55, "scaled softmax(q·k/√d_k)", COLORS.blue, 13, "left"),
          ...bars("sc", sc, -4.5, -2.45, 9, 1.7, COLORS.blue),
          ...frame(
            "hl",
            -4.5 + (i + 0.5) * 1.8,
            -2.45 + ((sc[i] ?? 0) * 1.7) / 2,
            1.65,
            (sc[i] ?? 0) * 1.7 + 0.15,
            COLORS.yellow,
          ),
          txt(
            "note",
            0,
            2.75,
            "unscaled saturates to one-hot as d_k grows; scaled stays usable",
            COLORS.muted,
            13,
          ),
        ];
      },
    ),
    defineConcept(
      "Multi-head attention subspaces",
      "h parallel heads attend in different learned subspaces; each head uses d_k = d_model/h.",
      "§3.2.2, pp. 4-5",
      slider("heads", "Heads h", 1, 16, 1, 8),
      (v) =>
        `\\mathrm{Concat}(\\mathrm{head}_1,\\dots,\\mathrm{head}_{${v}})W^O,\\quad d_k=${512 / v}`,
      (v, u) => {
        const rows = Array.from({ length: v }, (_, h) =>
          softmax(TOKENS.map((_tok, j) => -1.3 * Math.abs(j - ((h * 3) % 8)))),
        );
        const hl = Math.min(v - 1, Math.floor(u * v));
        return [
          ...grid("heads", rows, -5.6, 2.5, 9.6, 4.6, COLORS.purple),
          ...TOKENS.map((tok, j) =>
            txt(`tok-${j}`, -5.6 + (j + 0.5) * 1.2, 2.85, tok, COLORS.muted, 12),
          ),
          ...frame("hl", -0.8, 2.5 - ((hl + 0.5) * 4.6) / v, 9.7, 4.6 / v, COLORS.yellow),
          txt("note", 5.6, 0.6, `head ${hl + 1}/${v}`, COLORS.yellow, 14),
          txt("note2", 5.6, 0.05, "total cost ≈", COLORS.muted, 12),
          txt("note3", 5.6, -0.4, "single head", COLORS.muted, 12),
        ];
      },
    ),
    defineConcept(
      "Causal masking in the decoder",
      "Future positions are set to -infinity before softmax, so position i sees only outputs < i.",
      "§3.2.3, p. 5",
      slider("query", "Query position", 0, 7, 1, 4),
      (v) => `\\alpha_{ij}=0\\ \\mathrm{for}\\ j>i,\\quad i=${v}`,
      (v, u) => {
        const rows = TOKENS.map((_, i) => {
          const w = TOKENS.map((_tok, j) => (j <= i ? Math.exp(-0.7 * Math.abs(i - j)) : 0));
          const s = w.reduce((a, b) => a + b, 0);
          return w.map((x) => x / s);
        });
        const masked = TOKENS.map((_row, i) => TOKENS.map((_col, j) => (j > i ? 0.55 : 0)));
        const col = Math.min(7, Math.floor(u * 8));
        return [
          ...grid("attn", rows, -4.4, 2.5, 8.8, 4.8, COLORS.blue),
          ...grid("mask", masked, -4.4, 2.5, 8.8, 4.8, COLORS.red),
          ...TOKENS.map((tok, j) =>
            txt(`k-${j}`, -4.4 + (j + 0.5) * 1.1, 2.85, tok, COLORS.muted, 12),
          ),
          ...TOKENS.map((tok, i) =>
            txt(
              `q-${i}`,
              -5.3,
              2.5 - (i + 0.5) * 0.6,
              tok,
              i === v ? COLORS.yellow : COLORS.muted,
              12,
              "right",
            ),
          ),
          ...frame("row", 0, 2.5 - (v + 0.5) * 0.6, 8.9, 0.62, COLORS.yellow),
          ...frame("col", -4.4 + (col + 0.5) * 1.1, 0.1, 1.12, 4.85, COLORS.green),
          txt("note", 5.9, 0.6, "red = masked", COLORS.red, 13),
          txt("note2", 5.9, 0.1, "future (-∞ → 0)", COLORS.muted, 12),
        ];
      },
    ),
    defineConcept(
      "Encoder-decoder cross-attention",
      "Decoder queries attend over encoder memory keys/values: every output position reads all inputs.",
      "§3.2.3, p. 5",
      slider("step", "Decoder step", 0, 5, 1, 2),
      (v) => `Q=\\mathrm{decoder}_{${v}},\\quad K,V=\\mathrm{encoder\\ output}`,
      (v, u) => {
        const w = softmax(TOKENS.slice(0, 6).map((_, j) => -1.1 * Math.abs(j - v * 1.15)));
        const qx = -5 + v * 2;
        const pulse = 0.6 + 0.4 * Math.sin(u * Math.PI * 4);
        return [
          txt("enc", 0, 2.85, "encoder memory (keys / values)", COLORS.muted, 13),
          ...TOKENS.slice(0, 6).flatMap((tok, j) =>
            box(
              `enc-${j}`,
              -5 + j * 2,
              2.1,
              1.7,
              0.75,
              tok,
              COLORS.blue,
              0.25 + 0.65 * (w[j] ?? 0),
            ),
          ),
          ...w.map((a, j) =>
            line(
              `flow-${j}`,
              qx,
              -0.9,
              -5 + j * 2,
              1.7,
              COLORS.yellow,
              1 + 7 * a,
              (0.15 + 0.85 * a) * pulse,
            ),
          ),
          ...box("query", qx, -1.45, 2.1, 0.85, `query ${v}`, COLORS.orange, 0.8),
          ...bars("vals", w, -5.6, -3.1, 11.2, 0.9, COLORS.green),
          txt("note", 6.9, -1.45, "weights α", COLORS.green, 12, "left"),
        ];
      },
    ),
    defineConcept(
      "Residual connections and layer norm",
      "Each sub-layer outputs LayerNorm(x + Sublayer(x)); all streams keep dimension d_model = 512.",
      "§3.1, p. 3",
      slider("gain", "Sublayer gain", 0, 2, 0.05, 1),
      (v) => `\\mathrm{LayerNorm}(x+${fmt(v)}\\cdot F(x)),\\quad N=6\\ \\mathrm{layers}`,
      (v, u) => {
        const x = [0.8, -0.4, 1.1, 0.2, -0.9, 0.5];
        const sum = x.map((a, i) => a + v * Math.sin(i * 1.7));
        const mean = sum.reduce((a, b) => a + b, 0) / sum.length;
        const sd = Math.sqrt(sum.reduce((a, b) => a + (b - mean) ** 2, 0) / sum.length) || 1;
        const norm = sum.map((a) => (a - mean) / sd);
        const layer = Math.min(5, Math.floor(u * 6));
        return [
          txt("l1", -7.6, 2.2, "x (residual stream)", COLORS.blue, 13, "left"),
          ...bars("x", x, -4.2, 1.45, 7.2, 0.65, COLORS.blue),
          txt("l2", -7.6, 0.55, "x + F(x)", COLORS.orange, 13, "left"),
          ...bars("sum", sum, -4.2, -0.2, 7.2, 0.4, COLORS.orange),
          txt("l3", -7.6, -1.1, "LayerNorm: mean 0, var 1", COLORS.green, 13, "left"),
          ...bars("norm", norm, -4.2, -2.15, 7.2, 0.5, COLORS.green),
          ...Array.from({ length: 6 }, (_, i) =>
            rect(
              `layer-${i}`,
              5.6,
              2.1 - i * 0.78,
              2.2,
              0.62,
              COLORS.purple,
              i === layer ? 0.95 : 0.3,
            ),
          ),
          txt("note", 5.6, -2.85, `layer ${layer + 1}/6`, COLORS.muted, 12),
        ];
      },
    ),
    defineConcept(
      "Position-wise feed-forward network",
      "The same two-layer ReLU network (512 -> 2048 -> 512) is applied to each position separately.",
      "§3.3, p. 5",
      slider("pos", "Position", 0, 7, 1, 3),
      (v) => `\\mathrm{FFN}(x_{${v}})=\\max(0,x_{${v}}W_1+b_1)W_2+b_2`,
      (v, u) => {
        const input = Array.from({ length: 8 }, (_, i) => Math.sin(v * 0.9 + i * 1.3));
        const hidden = Array.from({ length: 16 }, (_, i) =>
          Math.max(0, Math.sin(v + i * 0.75) + 0.35 * Math.cos(i)),
        );
        const output = Array.from({ length: 8 }, (_, i) => Math.sin(v * 0.7 + i * 1.1) * 0.8);
        const hl = Math.min(7, Math.floor(u * 8));
        return [
          ...TOKENS.map((tok, j) =>
            txt(
              `tok-${j}`,
              -5.25 + j * 1.5,
              2.85,
              tok,
              j === v ? COLORS.yellow : j === hl ? COLORS.green : COLORS.muted,
              12,
            ),
          ),
          txt("l1", -7.6, 1.9, "in 512", COLORS.blue, 12, "left"),
          ...bars("in", input, -5.6, 1.15, 11.2, 0.6, COLORS.blue),
          txt("l2", -7.6, 0.35, "hidden 2048 (ReLU ≥ 0)", COLORS.orange, 12, "left"),
          ...bars("hid", hidden, -5.6, -0.55, 11.2, 0.85, COLORS.orange),
          txt("l3", -7.6, -1.55, "out 512", COLORS.green, 12, "left"),
          ...bars("out", output, -5.6, -2.5, 11.2, 0.6, COLORS.green),
          txt(
            "note",
            0,
            -3.35,
            "identical weights at every position; different per layer",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Sinusoidal positional encoding",
      "Sine/cosine encodings across geometric wavelengths inject order without recurrence or convolution.",
      "§3.5, p. 6",
      slider("pos", "Position pos", 0, 63, 1, 12),
      (v) => `PE_{(${v},2i)}=\\sin(${v}/10000^{2i/d}),\\ PE_{(${v},2i+1)}=\\cos(${v}/10000^{2i/d})`,
      (v, u) => {
        const pe = Array.from({ length: 16 }, (_, k) => {
          const i = Math.floor(k / 2);
          const a = v / 10000 ** ((2 * i) / 16);
          return k % 2 === 0 ? Math.sin(a) : Math.cos(a);
        });
        const sweep = u * 63;
        return [
          ...panel("position", "sin / cos"),
          ...[0, 2, 4].map((i) =>
            curve(
              `wave-${i}`,
              (x) => Math.sin(x / 10000 ** ((2 * i) / 16)),
              0,
              63,
              -1.15,
              1.15,
              [COLORS.orange, COLORS.pink, COLORS.purple][i / 2] ?? COLORS.orange,
            ),
          ),
          line("marker", px(v, 0, 63), -2.7, px(v, 0, 63), 2.35, COLORS.yellow, 2),
          line("sweep", px(sweep, 0, 63), -2.7, px(sweep, 0, 63), 2.35, COLORS.green, 1.5, 0.7),
          ...bars("pe", pe, -5.6, -3.55, 11.2, 0.55, COLORS.orange),
          txt("note", 0, 2.85, "wavelengths: 2π … 10000·2π (geometric)", COLORS.muted, 12),
        ];
      },
    ),
    defineConcept(
      "Tied embeddings and output softmax",
      "One weight matrix serves input embedding and pre-softmax projection; embeddings scale by sqrt(d_model).",
      "§3.4, p. 5",
      slider("logD", "log2 d_model", 6, 10, 1, 9),
      (v) =>
        `W_{\\mathrm{out}}=W_{\\mathrm{emb}}^{\\top},\\quad \\sqrt{d_{\\mathrm{model}}}=${fmt(Math.sqrt(2 ** v), 1)}`,
      (v, u) => {
        const scale = Math.sqrt(2 ** v);
        const tok = Math.min(5, Math.floor(u * 6));
        const emb = Array.from({ length: 8 }, (_, i) => Math.sin(tok * 2 + i * 1.4));
        return [
          ...box("emb", -4.6, 1.7, 4.6, 1.1, "embedding W", COLORS.blue, 0.55),
          ...box("out", 4.6, 1.7, 4.6, 1.1, "output Wᵀ (shared)", COLORS.blue, 0.55),
          line("tie", -2.3, 1.7, 2.3, 1.7, COLORS.yellow, 3),
          txt("tie-t", 0, 2.15, "same matrix", COLORS.yellow, 13),
          txt("l1", -7.6, 0.35, `token "${TOKENS[tok]}" embedding`, COLORS.muted, 13, "left"),
          ...bars("raw", emb, -5.6, -0.55, 5.2, 0.75, COLORS.muted),
          txt("l2", 0.6, 0.35, `× √d_model = ${fmt(scale, 1)}`, COLORS.orange, 13, "left"),
          ...bars("scaled", emb, 0.6, -0.55, 5.2, 0.75, COLORS.orange, scale / 22.6),
          txt(
            "note",
            0,
            -2.2,
            "sharing ties input/output geometry and saves parameters",
            COLORS.muted,
            13,
          ),
          txt(
            "note2",
            0,
            -2.75,
            "decoder output → linear → softmax over vocabulary",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Constant path length self-attention",
      "Self-attention connects any two positions in O(1) steps; recurrence needs O(n), convolution O(log_k n).",
      "§4, Table 1, p. 6",
      slider("logN", "log2 sequence length n", 3, 10, 0.1, 7),
      (v) =>
        `n=${Math.round(2 ** v)}:\\ \\mathrm{path}_{\\mathrm{attn}}=1,\\ \\mathrm{path}_{\\mathrm{rnn}}=n`,
      (v, u) => {
        const sweep = 3 + u * 7;
        return [
          ...panel("log2 n", "log2 max path length"),
          curve("attn", () => 0, 3, 10, -0.4, 10.4, COLORS.green, 3.5),
          curve(
            "conv",
            (x) => Math.log2(Math.max(1, x / Math.log2(3))),
            3,
            10,
            -0.4,
            10.4,
            COLORS.orange,
          ),
          curve("rnn", (x) => x, 3, 10, -0.4, 10.4, COLORS.red),
          line("marker", px(v, 3, 10), -2.7, px(v, 3, 10), 2.35, COLORS.yellow, 2),
          dot("sweep", px(sweep, 3, 10), py(sweep, -0.4, 10.4), COLORS.red),
          txt(
            "la",
            4.6,
            py(0.35, -0.4, 10.4),
            "self-attention O(1), seq. ops O(1)",
            COLORS.green,
            13,
            "left",
          ),
          txt("lc", 4.6, py(2.2, -0.4, 10.4), "convolution O(log_k n)", COLORS.orange, 13, "left"),
          txt("lr", 2.2, py(8.6, -0.4, 10.4), "recurrent O(n)", COLORS.red, 13, "left"),
          txt(
            "note",
            0,
            -3.45,
            "per-layer cost: attention O(n²·d) vs recurrent O(n·d²)",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
    defineConcept(
      "Warmup then inverse-square-root schedule",
      "Adam learning rate rises linearly for warmup_steps, then decays as 1/sqrt(step).",
      "§5.3, p. 7",
      slider("logWarmup", "log10 warmup steps", 2, 4.6, 0.05, 3.6),
      (v) =>
        `\\mathrm{lrate}=d_{\\mathrm{model}}^{-0.5}\\min(\\mathrm{step}^{-0.5},\\mathrm{step}\\cdot ${Math.round(10 ** v)}^{-1.5})`,
      (v, u) => {
        const warm = 10 ** v;
        const lr = (logStep: number) => {
          const s = 10 ** logStep;
          return Math.min(s ** -0.5, s * warm ** -1.5) / warm ** -0.5;
        };
        const sweep = 1 + u * 4;
        return [
          ...panel("log10 training step", "learning rate (peak = 1)"),
          curve("lr", lr, 1, 5, 0, 1.15, COLORS.blue, 3.5),
          line(
            "warm",
            px(v, 1, 5),
            -2.7,
            px(v, 1, 5),
            py(1, 0, 1.15),
            COLORS.yellow,
            2,
            0.9,
            [6, 4],
          ),
          dot("peak", px(v, 1, 5), py(1, 0, 1.15), COLORS.yellow),
          dot("sweep", px(sweep, 1, 5), py(lr(sweep), 0, 1.15), COLORS.green),
          txt(
            "l1",
            px(v, 1, 5) + 0.25,
            py(0.82, 0, 1.15),
            `warmup = ${Math.round(warm)} steps`,
            COLORS.yellow,
            13,
            "left",
          ),
          txt("l2", -6.2, py(0.45, 0, 1.15), "linear warmup", COLORS.muted, 12, "left"),
          txt("l3", 3.4, py(0.45, 0, 1.15), "decay ∝ step^-1/2", COLORS.muted, 12, "left"),
          txt(
            "note",
            0,
            -3.45,
            "Adam β1 = 0.9, β2 = 0.98, ε = 10^-9 (paper uses 4000 warmup steps)",
            COLORS.muted,
            12,
          ),
        ];
      },
    ),
  ],
);
