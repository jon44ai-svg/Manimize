/**
 * Structural scoring for wave-4 eval tasks: presence of 3D node
 * kinds, palette/colormap/camera3d, distinct semantic colours and
 * narration, checked against the parsed envelope (not keyword
 * presence in titles). Unknown task ids score no problems.
 */
import { WAVE4_REQUIREMENTS } from "./eval-wave4-tasks.js";

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

interface EnvelopeFacts {
  readonly nodeKinds: ReadonlySet<string>;
  readonly palettes: readonly string[];
  readonly hasColormap: boolean;
  readonly hasCamera3d: boolean;
  readonly colors: ReadonlySet<string>;
  readonly narrationBlocks: number;
  readonly narrationOps: number;
}

function scenesOf(envelope: Json): Json[] {
  const scenes: Json[] = [];
  if (isRecord(envelope["scene"])) scenes.push(envelope["scene"]);
  const artifact = envelope["artifact"];
  if (isRecord(artifact) && Array.isArray(artifact["blocks"])) {
    for (const block of artifact["blocks"]) {
      if (isRecord(block) && block["kind"] === "diagram" && isRecord(block["scene"])) {
        scenes.push(block["scene"]);
      }
    }
  }
  return scenes;
}

function narrationCount(envelope: Json): { blocks: number; ops: number } {
  let blocks = 0;
  const artifact = envelope["artifact"];
  if (isRecord(artifact) && Array.isArray(artifact["blocks"])) {
    for (const block of artifact["blocks"]) {
      if (isRecord(block) && block["kind"] === "text" && typeof block["narration"] === "string") {
        if (block["narration"].trim().length > 0) blocks += 1;
      }
    }
  }
  let ops = 0;
  if (Array.isArray(envelope["ops"])) {
    for (const op of envelope["ops"]) {
      if (isRecord(op) && typeof op["narration"] === "string" && op["narration"].trim() !== "") {
        ops += 1;
      }
    }
  }
  return { blocks, ops };
}

function factsOf(envelopeText: string): EnvelopeFacts | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(envelopeText);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const nodeKinds = new Set<string>();
  const palettes: string[] = [];
  const colors = new Set<string>();
  let hasColormap = false;
  let hasCamera3d = false;
  for (const scene of scenesOf(parsed)) {
    if (typeof scene["palette"] === "string") palettes.push(scene["palette"]);
    if (isRecord(scene["camera3d"])) hasCamera3d = true;
    if (!Array.isArray(scene["nodes"])) continue;
    for (const node of scene["nodes"]) {
      if (!isRecord(node)) continue;
      if (typeof node["kind"] === "string") nodeKinds.add(node["kind"]);
      if (typeof node["colormap"] === "string") hasColormap = true;
      if (typeof node["color"] === "string") colors.add(node["color"].toLowerCase());
      const style = node["style"];
      if (isRecord(style)) {
        if (typeof style["stroke"] === "string") colors.add(style["stroke"].toLowerCase());
        if (typeof style["fill"] === "string") colors.add(style["fill"].toLowerCase());
      }
    }
  }
  const narration = narrationCount(parsed);
  return {
    nodeKinds,
    palettes,
    hasColormap,
    hasCamera3d,
    colors,
    narrationBlocks: narration.blocks,
    narrationOps: narration.ops,
  };
}

/** Problems for one wave-4 task attempt; empty array means pass. */
export function checkWave4Task(taskId: string, envelopeText: string): readonly string[] {
  const requirement = WAVE4_REQUIREMENTS[taskId];
  if (requirement === undefined) return [];
  const facts = factsOf(envelopeText);
  if (facts === null) return ["wave4: envelope is not a JSON object"];
  const problems: string[] = [];
  for (const kind of requirement.nodeKinds ?? []) {
    if (!facts.nodeKinds.has(kind)) problems.push(`wave4: missing ${kind} node`);
  }
  for (const kind of requirement.forbidNodeKinds ?? []) {
    if (facts.nodeKinds.has(kind)) problems.push(`wave4: unexpected ${kind} node in 2D scene`);
  }
  if (
    requirement.paletteAnyOf !== undefined &&
    !facts.palettes.some((palette) => requirement.paletteAnyOf?.includes(palette))
  ) {
    problems.push(`wave4: palette not in [${requirement.paletteAnyOf.join(", ")}]`);
  }
  if (requirement.colormap === true && !facts.hasColormap) {
    problems.push("wave4: missing surface colormap");
  }
  if (requirement.camera3d === true && !facts.hasCamera3d) {
    problems.push("wave4: missing camera3d");
  }
  const minColors = requirement.distinctColorsAtLeast ?? 0;
  if (facts.colors.size < minColors) {
    problems.push(`wave4: ${facts.colors.size} distinct colours, need ${minColors}`);
  }
  const minBlocks = requirement.narrationBlocksAtLeast ?? 0;
  if (facts.narrationBlocks < minBlocks) {
    problems.push(`wave4: ${facts.narrationBlocks} narrated text blocks, need ${minBlocks}`);
  }
  const minOps = requirement.narrationOpsAtLeast ?? 0;
  if (facts.narrationOps < minOps) {
    problems.push(`wave4: ${facts.narrationOps} narration ops, need ${minOps}`);
  }
  return problems;
}
