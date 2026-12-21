/**
 * Wave-4 eval tasks (3D, semantic colour, narration): 8 tasks added
 * to the 110-task suite in scripts/eval100-config.ts, taking it to
 * 118. Task definitions live here (scripts/) because apps/web is
 * another stream's territory this wave; categories reuse the web
 * suite's vocabulary so results import into the tradeoff view.
 * Structural requirements are checked in eval-wave4-scoring.ts.
 */
import type { EvalTask } from "../apps/web/src/model-intel/evalTypes.js";

export interface Wave4Requirement {
  /** Node kinds that must all appear (scene or any artifact diagram). */
  readonly nodeKinds?: readonly string[];
  /** Node kinds that must not appear (2D-default check). */
  readonly forbidNodeKinds?: readonly string[];
  /** Scene palette must be one of these tokens. */
  readonly paletteAnyOf?: readonly string[];
  readonly colormap?: boolean;
  readonly camera3d?: boolean;
  readonly distinctColorsAtLeast?: number;
  readonly narrationBlocksAtLeast?: number;
  readonly narrationOpsAtLeast?: number;
}

const ALL_PALETTES = ["default", "viridis", "plasma", "colorblind", "mono"];
const KINDS_3D = ["axes3d", "surface3d", "points3d", "line3d", "vector3d", "curve3d", "solid3d"];

interface Wave4Row {
  readonly task: EvalTask;
  readonly requirement: Wave4Requirement;
}

function row(
  id: string,
  category: EvalTask["category"],
  prompt: string,
  expectKind: EvalTask["expectKind"],
  keywords: readonly string[],
  requirement: Wave4Requirement,
): Wave4Row {
  const checks: EvalTask["checks"] = [
    { type: "keyword-all", values: keywords },
    ...(expectKind === "artifact" ? [{ type: "multi-diagram" } as const] : []),
  ];
  return {
    task: { id, category, prompt, expectKind, checks, withSceneHistory: false },
    requirement,
  };
}

const ROWS: readonly Wave4Row[] = [
  row(
    "wave4-surface-colormap",
    "function-plots",
    "Show a 3D surface z = f(x, y) for sin(x)cos(y) with a viridis colormap and an amplitude slider",
    "scene",
    ["surface3d"],
    {
      nodeKinds: ["axes3d", "surface3d"],
      paletteAnyOf: ["viridis", "plasma"],
      colormap: true,
      camera3d: true,
    },
  ),
  row(
    "wave4-saddle-surface",
    "calculus",
    "Visualize a multivariable saddle surface in 3D, colour encoding height",
    "scene",
    ["surface3d"],
    { nodeKinds: ["surface3d"], colormap: true, camera3d: true },
  ),
  row(
    "wave4-vectors-space",
    "linear-algebra",
    "Draw vectors in 3D space and their cross product, one colour per vector",
    "scene",
    ["vector3d"],
    {
      nodeKinds: ["axes3d", "vector3d"],
      paletteAnyOf: ALL_PALETTES,
      distinctColorsAtLeast: 2,
      camera3d: true,
    },
  ),
  row(
    "wave4-helix-solid",
    "function-plots",
    "Animate a helix curve around a solid sphere in 3D",
    "scene",
    ["curve3d", "solid3d"],
    { nodeKinds: ["axes3d", "curve3d", "solid3d"], camera3d: true },
  ),
  row(
    "wave4-color-categories",
    "function-plots",
    "Plot sine, cosine and double-frequency sine with distinct colors for each category, colorblind-safe",
    "scene",
    ["colorblind"],
    { paletteAnyOf: ["colorblind"], distinctColorsAtLeast: 3 },
  ),
  row(
    "wave4-narration-patch",
    "artifacts",
    "The current artifact has blocks intro (text) and diagram-1 (diagram). Add narration to the artifact intro text block",
    "artifact-patch",
    ["narration"],
    { narrationOpsAtLeast: 1 },
  ),
  row(
    "wave4-narrated-artifact",
    "artifacts",
    "Create a narrated artifact explaining a 3D surface then a sine slice, with narration on each text block",
    "artifact",
    ["narration", "surface3d"],
    { nodeKinds: ["surface3d"], narrationBlocksAtLeast: 2 },
  ),
  row(
    "wave4-2d-default",
    "function-plots",
    "Plot a single-variable sine function in 2D with an amplitude slider",
    "scene",
    ["sine"],
    { forbidNodeKinds: KINDS_3D },
  ),
];

export const WAVE4_TASKS: readonly EvalTask[] = ROWS.map((entry) => entry.task);

export const WAVE4_REQUIREMENTS: Readonly<Record<string, Wave4Requirement>> = Object.fromEntries(
  ROWS.map((entry) => [entry.task.id, entry.requirement]),
);
