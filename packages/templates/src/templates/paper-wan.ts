import type { Particle, SceneNode } from "@manimize/ir/frame";
import { COLORS, baseScene, fmt, texLabel } from "../shared.js";
import { defineTemplate, num } from "../types.js";

/**
 * Wan-Animate-2 (Wang et al., 2026, arXiv:2608.06009) — paper explainer.
 * A reference image plus a driving video feed a dual-branch Diffusion
 * Transformer directly (no motion extractor / pose estimator in between):
 * an appearance branch reads the reference, a motion branch reads the raw
 * driving tokens, and the fused model denoises output frames over time.
 * Viewpoint is steered by text; the Lite variant streams chunk-by-chunk
 * in real time with self-forcing.
 *
 * NOTE: uses the `rect` node kind ({id,kind:"rect",at:[cx,cy],width,
 * height,style:{fill,stroke,opacity,width}}). Typecheck depends on
 * RectNode landing in @manimize/ir/frame; until then rect literals are
 * the only expected errors in this file.
 */

const BOUNDS = { xMin: -8, xMax: 8, yMin: -4.5, yMax: 4.5 };
const DURATION = 10;
const PARAMS = [
  { key: "steps", label: "Denoising steps", min: 4, max: 40, step: 1, default: 20, tex: "N" },
  {
    key: "viewpoint",
    label: "Viewpoint angle",
    min: -60,
    max: 60,
    step: 1,
    default: 25,
    unit: "°",
    tex: "\\phi",
  },
  {
    key: "motion",
    label: "Motion strength",
    min: 0,
    max: 1.5,
    step: 0.05,
    default: 1,
    tex: "\\lambda_m",
  },
] as const;

/** Deterministic hash noise in [0,1) — no Math.random, same frame every run. */
const rand01 = (seed: number): number => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};

interface Pose {
  readonly head: readonly [number, number];
  readonly neck: readonly [number, number];
  readonly hip: readonly [number, number];
  readonly handL: readonly [number, number];
  readonly handR: readonly [number, number];
  readonly footL: readonly [number, number];
  readonly footR: readonly [number, number];
}

/** Stick-figure pose at a phase; swing amplitude scales with motion strength. */
function poseAt(cx: number, cy: number, scale: number, phase: number, motion: number): Pose {
  const swing = Math.sin(phase) * 0.55 * motion;
  const bob = Math.abs(Math.cos(phase)) * 0.07 * motion;
  const x = (dx: number): number => cx + dx * scale;
  const y = (dy: number): number => cy + (dy + bob) * scale;
  return {
    head: [x(0), y(0.78)],
    neck: [x(0), y(0.52)],
    hip: [x(0), y(-0.08)],
    handL: [x(-0.52), y(0.18 + swing * 0.55)],
    handR: [x(0.52), y(0.18 - swing * 0.55)],
    footL: [x(-0.3 + swing * 0.5), y(-0.85)],
    footR: [x(0.3 - swing * 0.5), y(-0.85)],
  };
}

/** Character silhouette (head + limbs) as plain nodes, x-foreshortened by xScale. */
function silhouette(
  prefix: string,
  cx: number,
  cy: number,
  scale: number,
  phase: number,
  motion: number,
  color: string,
  opacity: number,
  xScale = 1,
): SceneNode[] {
  const p = poseAt(0, 0, scale, phase, motion);
  const at = (v: readonly [number, number]): readonly [number, number] => [
    cx + v[0] * xScale,
    cy + v[1],
  ];
  const limb = (
    id: string,
    from: readonly [number, number],
    to: readonly [number, number],
  ): SceneNode => ({
    id: `${prefix}-${id}`,
    kind: "line",
    from: at(from),
    to: at(to),
    style: { stroke: color, width: 3.5, opacity },
  });
  return [
    limb("torso", p.neck, p.hip),
    limb("arm-l", p.neck, p.handL),
    limb("arm-r", p.neck, p.handR),
    limb("leg-l", p.hip, p.footL),
    limb("leg-r", p.hip, p.footR),
    {
      id: `${prefix}-head`,
      kind: "circle",
      center: at(p.head),
      radius: 0.17 * scale,
      style: { fill: color, stroke: color, opacity },
    },
  ];
}

const text = (
  id: string,
  x: number,
  y: number,
  value: string,
  color: string = COLORS.fg,
  fontSize = 16,
  align: "left" | "center" | "right" = "center",
): SceneNode => ({
  id,
  kind: "text",
  at: [x, y],
  text: value,
  align,
  style: { fill: color, fontSize },
});

export const paperWan = defineTemplate({
  id: "paper-wan",
  title: "Wan-Animate-2 (Wang et al., 2026)",
  description:
    "Reference image + driving video into a dual-branch Diffusion Transformer with no motion " +
    "extractor; frames denoise over time, viewpoint is text-controlled, Lite streams in real time.",
  params: PARAMS,
  duration: DURATION,
  texLabels: (p) => [
    "\\text{Wan-Animate-2 (Wang et al. 2026, arXiv:2608.06009)}",
    `I_{\\mathrm{ref}} + V_{\\mathrm{drive}} \\;\\xrightarrow{\\text{dual-branch DiT}}\\; \\{\\hat{x}_f\\}_{f=1}^{F},\\quad N=${fmt(num(p, "steps"), 0)}\\ \\text{steps}`,
    `\\text{prompt: “view from } ${fmt(num(p, "viewpoint"), 0)}^\\circ\\text{”},\\quad \\lambda_m=${fmt(num(p, "motion"))}`,
  ],
  build: (p, t) => {
    const steps = Math.round(num(p, "steps"));
    const viewpoint = num(p, "viewpoint");
    const motion = num(p, "motion");
    const u = t / DURATION;
    const drivePhase = (t / 1.6) * Math.PI * 2;
    const nodes: SceneNode[] = [];

    nodes.push(
      text("title", -7.8, 4.22, "Wan-Animate-2 — character animation", COLORS.fg, 23, "left"),
    );
    nodes.push(
      texLabel("cite", 2.6, 4.2, "\\text{Wang et al. 2026 · arXiv:2608.06009}", COLORS.muted, 15),
    );

    /* ---- inputs (left column) ---- */
    nodes.push({
      id: "ref-frame",
      kind: "rect",
      at: [-6.45, 1.85],
      width: 2.3,
      height: 2.5,
      style: { fill: "rgba(255,126,182,0.10)", stroke: COLORS.pink, opacity: 1, width: 2 },
    });
    nodes.push(...silhouette("ref-char", -6.45, 1.8, 1.05, 0.6, 0.35, COLORS.pink, 0.95));
    nodes.push(texLabel("ref-tex", -7.48, 2.86, "I_{\\mathrm{ref}}", COLORS.pink, 16));
    nodes.push(text("ref-label", -6.45, 0.34, "reference image", COLORS.pink, 15));

    nodes.push({
      id: "drive-frame",
      kind: "rect",
      at: [-6.45, -1.55],
      width: 2.3,
      height: 2.1,
      style: { fill: "rgba(255,159,67,0.10)", stroke: COLORS.orange, opacity: 1, width: 2 },
    });
    nodes.push(
      ...silhouette("drive-char", -6.45, -1.5, 0.85, drivePhase, motion, COLORS.orange, 0.95),
    );
    nodes.push(texLabel("drive-tex", -7.48, -0.78, "V_{\\mathrm{drive}}", COLORS.orange, 16));
    nodes.push(text("drive-label", -6.45, -2.86, "driving video", COLORS.orange, 15));

    // The headline design choice: nothing between the video and the model.
    nodes.push({
      id: "no-extractor",
      kind: "rect",
      at: [-6.45, -3.72],
      width: 2.3,
      height: 0.62,
      style: { fill: "rgba(252,98,85,0.08)", stroke: COLORS.red, opacity: 0.75, width: 1.5 },
    });
    nodes.push(
      {
        id: "no-ext-x1",
        kind: "line",
        from: [-7.55, -4.0],
        to: [-5.35, -3.44],
        style: { stroke: COLORS.red, width: 1.5, opacity: 0.55 },
      },
      {
        id: "no-ext-x2",
        kind: "line",
        from: [-7.55, -3.44],
        to: [-5.35, -4.0],
        style: { stroke: COLORS.red, width: 1.5, opacity: 0.55 },
      },
    );
    nodes.push(text("no-ext-label", -6.45, -3.72, "no motion extractor", COLORS.red, 14));

    /* ---- dual-branch DiT (center) ---- */
    const branch = (id: string, cy: number, h: number, color: string, fill: string): SceneNode => ({
      id,
      kind: "rect",
      at: [-1.55, cy],
      width: 3.4,
      height: h,
      style: { fill, stroke: color, opacity: 1, width: 2 },
    });
    nodes.push(branch("appearance-branch", 2.35, 1.15, COLORS.pink, "rgba(255,126,182,0.10)"));
    nodes.push(branch("motion-branch", 0.95, 1.15, COLORS.orange, "rgba(255,159,67,0.10)"));
    nodes.push(branch("fusion", -0.55, 1.3, COLORS.blue, "rgba(88,196,221,0.12)"));
    nodes.push(text("appearance-label", -1.55, 2.56, "appearance branch", COLORS.pink, 17));
    nodes.push({
      id: "appearance-tex",
      kind: "tex",
      at: [-1.55, 2.14],
      align: "center",
      tex: "\\text{identity from } I_{\\mathrm{ref}}",
      style: { fill: COLORS.muted, fontSize: 14 },
    });
    nodes.push(text("motion-label", -1.55, 1.16, "motion branch", COLORS.orange, 17));
    nodes.push({
      id: "motion-tex",
      kind: "tex",
      at: [-1.55, 0.74],
      align: "center",
      tex: "\\text{raw driving tokens, end-to-end}",
      style: { fill: COLORS.muted, fontSize: 14 },
    });
    nodes.push(text("fusion-label", -1.55, -0.34, "dual-branch DiT", COLORS.blue, 18));
    nodes.push({
      id: "fusion-tex",
      kind: "tex",
      at: [-1.55, -0.78],
      align: "center",
      tex: "\\text{joint denoising of every frame}",
      style: { fill: COLORS.muted, fontSize: 14 },
    });

    // Input arrows + travelling packets; motion arrows carry the pose across.
    nodes.push(
      {
        id: "arrow-ref",
        kind: "vector",
        from: [-5.28, 2.35],
        to: [-3.32, 2.35],
        style: { stroke: COLORS.pink, width: 2.5 },
      },
      {
        id: "arrow-drive",
        kind: "line",
        from: [-5.28, -1.1],
        to: [-3.32, 0.8],
        style: { stroke: COLORS.orange, width: 1.5, opacity: 0.5, dash: [5, 5] },
      },
      {
        id: "arrow-app-fuse",
        kind: "vector",
        from: [-2.3, 1.76],
        to: [-2.3, 0.16],
        style: { stroke: COLORS.pink, width: 2, opacity: 0.8 },
      },
      {
        id: "arrow-mot-fuse",
        kind: "vector",
        from: [-0.8, 0.36],
        to: [-0.8, 0.16],
        style: { stroke: COLORS.orange, width: 2, opacity: 0.8 },
      },
      {
        id: "arrow-out",
        kind: "vector",
        from: [0.18, -0.2],
        to: [1.48, 1.15],
        style: { stroke: COLORS.blue, width: 2.5 },
      },
    );
    const drivePose = poseAt(-6.45, -1.5, 0.85, drivePhase, motion);
    const joints: readonly (readonly [number, number])[] = [
      drivePose.handR,
      drivePose.head,
      drivePose.footR,
    ];
    joints.forEach((joint, i) => {
      const len = 0.55 + 0.75 * motion;
      const pulse = 0.85 + 0.15 * Math.sin(t * 4 - i * 1.1);
      nodes.push({
        id: `motion-arrow-${i}`,
        kind: "vector",
        from: [joint[0] + 0.85, joint[1] + 0.55],
        to: [joint[0] + 0.85 + len * pulse, joint[1] + 0.55 + 0.45 * pulse],
        style: { stroke: COLORS.orange, width: 2.5, opacity: 0.9 },
      });
    });
    const packet = (
      id: string,
      from: readonly [number, number],
      to: readonly [number, number],
      off: number,
      color: string,
    ): SceneNode => {
      const f = (t / 2.2 + off) % 1;
      return {
        id,
        kind: "circle",
        center: [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f],
        radius: 0.07,
        style: { fill: color, stroke: color, opacity: 0.95 },
      };
    };
    nodes.push(packet("packet-ref", [-5.28, 2.35], [-3.32, 2.35], 0, COLORS.pink));
    nodes.push(packet("packet-drive", [-5.28, -1.1], [-3.32, 0.8], 0.45, COLORS.orange));
    nodes.push(packet("packet-out", [0.18, -0.2], [1.48, 1.15], 0.2, COLORS.blue));

    /* ---- Lite streaming (bottom center) ---- */
    nodes.push(text("lite-label", -1.55, -1.58, "Lite — real-time streaming", COLORS.green, 16));
    const chunkCount = 6;
    for (let i = 0; i < chunkCount; i++) {
      const fillAmt = clamp01(u * chunkCount - i);
      nodes.push({
        id: `lite-chunk-${i}`,
        kind: "rect",
        at: [-2.95 + i * 0.56, -2.2],
        width: 0.48,
        height: 0.55,
        style: {
          fill: COLORS.green,
          stroke: COLORS.green,
          opacity: 0.12 + 0.75 * fillAmt,
          width: 1.5,
        },
      });
    }
    nodes.push({
      id: "self-forcing-arrow",
      kind: "vector",
      from: [0.02, -2.68],
      to: [-2.95, -2.68],
      style: { stroke: COLORS.green, width: 2, opacity: 0.85 },
    });
    nodes.push({
      id: "lite-tex",
      kind: "tex",
      at: [-1.55, -3.02],
      align: "center",
      tex: "\\text{self-forcing: own chunks condition the next}",
      style: { fill: COLORS.muted, fontSize: 13 },
    });
    nodes.push(
      texLabel(
        "lite-caption",
        -3.25,
        -3.62,
        "\\text{chunk-wise, causal, no look-ahead}",
        COLORS.muted,
        13,
      ),
    );

    /* ---- output frame strip: noise -> character, frame by frame ---- */
    nodes.push(
      text("frames-label", 4.65, 3.42, "generated frames — denoising over time", COLORS.blue, 16),
    );
    const frameColors = [COLORS.pink, COLORS.purple, COLORS.blue, COLORS.green] as const;
    for (let i = 0; i < 4; i++) {
      const cx = 2.3 + i * 1.6;
      const cy = 1.85;
      // Each frame denoises in turn; progress is quantised to the step slider.
      const raw = smooth((u - i * 0.09) / 0.55);
      const q = Math.floor(raw * steps) / steps;
      nodes.push({
        id: `out-frame-${i}`,
        kind: "rect",
        at: [cx, cy],
        width: 1.4,
        height: 2.3,
        style: { fill: "rgba(88,196,221,0.06)", stroke: COLORS.blue, opacity: 0.9, width: 1.8 },
      });
      const noise: Particle[] = Array.from({ length: 42 }, (_, j) => {
        const nx = cx + (rand01(i * 100 + j * 2 + 1) - 0.5) * 1.24;
        const ny = cy + (rand01(i * 100 + j * 2 + 2) - 0.5) * 2.1;
        return { at: [nx, ny] as const, radius: 2.2, color: COLORS.fg, opacity: (1 - q) * 0.85 };
      });
      nodes.push({ id: `out-noise-${i}`, kind: "particles", items: noise });
      nodes.push(
        ...silhouette(
          `out-char-${i}`,
          cx,
          cy - 0.05,
          0.95,
          drivePhase * 0.35 + i * 0.95,
          motion,
          frameColors[i] ?? COLORS.blue,
          0.12 + 0.88 * q,
        ),
      );
      nodes.push({
        id: `out-frame-tex-${i}`,
        kind: "tex",
        at: [cx, 0.44],
        align: "center",
        tex: `\\hat{x}_{${i + 1}}`,
        style: { fill: COLORS.muted, fontSize: 14 },
      });
    }
    const globalP = clamp01(u / 0.72);
    nodes.push({
      id: "denoise-bar-bg",
      kind: "rect",
      at: [4.65, 0.02],
      width: 6.1,
      height: 0.16,
      style: { fill: COLORS.muted, stroke: COLORS.muted, opacity: 0.3, width: 1 },
    });
    nodes.push({
      id: "denoise-bar",
      kind: "rect",
      at: [1.6 + (6.1 * Math.max(globalP, 0.01)) / 2, 0.02],
      width: Math.max(6.1 * globalP, 0.06),
      height: 0.16,
      style: { fill: COLORS.blue, stroke: COLORS.blue, opacity: 0.95, width: 1 },
    });
    nodes.push(
      texLabel(
        "denoise-step",
        1.6,
        -0.36,
        `\\text{denoising step } ${Math.round(globalP * steps)} / ${steps}`,
        COLORS.muted,
        14,
      ),
    );

    /* ---- text viewpoint control: camera orbits, subject foreshortens ---- */
    nodes.push({
      id: "view-frame",
      kind: "rect",
      at: [4.65, -2.35],
      width: 6.1,
      height: 2.3,
      style: { fill: "rgba(199,146,234,0.07)", stroke: COLORS.purple, opacity: 0.9, width: 1.8 },
    });
    // Slider sets the target angle; the loop sweeps 0 -> phi -> 0 to show it.
    const phiDeg = viewpoint * (0.5 - 0.5 * Math.cos(u * Math.PI * 2));
    const phi = (phiDeg * Math.PI) / 180;
    const subj: readonly [number, number] = [5.7, -2.3];
    const cam: readonly [number, number] = [
      subj[0] + 2.35 * Math.sin(phi),
      subj[1] - 0.92 * Math.cos(phi),
    ];
    const arc = Array.from({ length: 33 }, (_, i) => {
      const a = ((-70 + (140 * i) / 32) * Math.PI) / 180;
      return [subj[0] + 2.35 * Math.sin(a), subj[1] - 0.92 * Math.cos(a)] as const;
    });
    nodes.push({
      id: "view-arc",
      kind: "plot",
      points: arc,
      style: { stroke: COLORS.purple, width: 1.5, opacity: 0.55, dash: [4, 4] },
    });
    nodes.push(
      {
        id: "frustum-head",
        kind: "line",
        from: cam,
        to: [subj[0], subj[1] + 0.72],
        style: { stroke: COLORS.purple, width: 1.5, opacity: 0.7 },
      },
      {
        id: "frustum-foot",
        kind: "line",
        from: cam,
        to: [subj[0], subj[1] - 0.78],
        style: { stroke: COLORS.purple, width: 1.5, opacity: 0.7 },
      },
    );
    nodes.push(
      ...silhouette(
        "view-char",
        subj[0],
        subj[1],
        0.82,
        drivePhase * 0.35,
        motion,
        COLORS.purple,
        0.95,
        Math.max(0.25, Math.cos(phi)),
      ),
    );
    nodes.push({
      id: "camera",
      kind: "rect",
      at: cam,
      width: 0.44,
      height: 0.3,
      style: { fill: COLORS.purple, stroke: COLORS.purple, opacity: 0.95, width: 1.5 },
    });
    nodes.push(
      text("view-label", 1.85, -1.55, "text viewpoint control", COLORS.purple, 15, "left"),
    );
    nodes.push(
      texLabel(
        "view-prompt",
        1.85,
        -1.95,
        `\\text{“view from } ${fmt(viewpoint, 0)}^\\circ\\text{”}`,
        COLORS.fg,
        15,
      ),
    );
    nodes.push(
      texLabel("view-phi", 1.85, -2.35, `\\phi = ${fmt(phiDeg, 0)}^\\circ`, COLORS.muted, 14),
    );
    nodes.push(
      texLabel("view-note", 1.85, -2.78, "\\text{same motion, new camera}", COLORS.muted, 13),
    );

    return baseScene(
      "paper-wan",
      "Wan-Animate-2 (Wang et al., 2026)",
      BOUNDS,
      DURATION,
      true,
      PARAMS,
      nodes,
    );
  },
});
