import type { Artifact, Scene } from "@manimize/ir";
import { MANIM_SHIM_PROMPT_SUMMARY } from "@manimize/manim-shim";
import { irSchemaSummary } from "./prompt-ir.js";
import { repairHints } from "./repair-hints.js";
import { ARTIFACT_ENVELOPE_LINES, ARTIFACT_GUIDANCE, artifactOutline } from "./prompt-artifact.js";
import {
  EXAMPLE_ARTIFACT_ENVELOPE,
  EXAMPLE_EXPLAIN_ENVELOPE,
  EXAMPLE_PATCH_ENVELOPE,
  EXAMPLE_PYTHON_ENVELOPE,
  EXAMPLE_SCENE_ENVELOPE,
} from "./prompt-examples.js";

/**
 * Prompt construction. The catalog entry is structural so the coordinator
 * can pass @manimize/templates `templates` directly (Template satisfies it)
 * or a filtered/reordered subset. Pipeline deliberately does not import
 * templates itself: llm tsconfig paths+rootDir reject cross-package src.
 */

export interface TemplateCatalogParam {
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly default: number;
}

export interface TemplateCatalogEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly params: readonly TemplateCatalogParam[];
  readonly duration: number;
}

/**
 * One catalog line: id, title and sliders only. Descriptions/durations
 * cost ~3.4k chars across the catalog on every call and added little
 * beyond the title; the template hint already names the best pattern.
 */
function catalogLine(entry: TemplateCatalogEntry): string {
  const params = entry.params
    .map((p) => `${p.key} [${p.min}..${p.max}] default ${p.default}`)
    .join(", ");
  const suffix = params === "" ? "" : ` Sliders: ${params}.`;
  return `- ${entry.id}: ${entry.title}.${suffix}`;
}

/** System prompt: envelope contract + IR summary + catalog + few-shot.
 * The python kind is advertised only when a sandbox runner is wired. */
export function buildSystemPrompt(
  catalog: readonly TemplateCatalogEntry[],
  pythonEnabled: boolean,
): string {
  return [
    "You are Manimize, an engine that turns math, physics and CS ideas into interactive animated visualizations (3Blue1Brown style).",
    "You emit one JSON object — the generation envelope — and nothing else: no prose, no markdown fences.",
    "",
    "Envelope, exactly one of:",
    '{"kind":"scene","scene":{...}} — a complete new Scene IR v1 scene.',
    '{"kind":"patch","ops":[RFC 6902 ops],"note":"what changed"} — edit the current scene. Prefer patch for small edits when a current scene is given; ops address the scene document (e.g. /nodes/1/style/stroke, /parameters/0/max, /nodes/- to append).',
    ...ARTIFACT_ENVELOPE_LINES,
    '{"kind":"explain","text":"..."} — answer in words, scene unchanged.',
    '{"kind":"clarify","text":"..."} — ask one short question when the request is genuinely ambiguous.',
    ...(pythonEnabled
      ? [
          '{"kind":"python","code":"...","note":"what it builds"} — Manim-like Python escape hatch, compiled to a scene by a sandbox. Prefer scene/patch; use python only when loops or computed geometry make code clearer.',
        ]
      : []),
    "",
    irSchemaSummary(),
    ...(pythonEnabled ? ["", MANIM_SHIM_PROMPT_SUMMARY] : []),
    "",
    ARTIFACT_GUIDANCE,
    "",
    "Design guidance: dark background, label axes and key quantities with tex nodes, expose the interesting quantity as a slider parameter, animate with timeline tracks (fade/draw-in, sweeps) instead of static scenes. Reuse ids and structure from the current scene when patching.",
    "3D vs 2D: use 3D nodes (axes3d + surface3d/points3d/line3d/vector3d/curve3d/solid3d, camera3d) only when the idea is inherently spatial — z = f(x,y) surfaces, multivariable functions, vectors/points in space, solids. Default to 2D for single-variable plots, diagrams and processes, where 3D only occludes. In 3D: symmetric ranges, one hero object, camera3d azimuthDeg ~-35, elevationDeg ~25, distance framing the axes; label all three axes.",
    'Colour is meaning, not decoration: one colour per concept, same colour = same quantity across nodes/diagrams, highlight the hero, mute context (grey, low opacity). Palette: "colorblind" when categories must stay distinguishable, "viridis"/"plasma" (palette or surface3d colormap) when height/value is the quantity — label what colour encodes — "mono" for single-quantity focus, else "default". Node color overrides palette. Keep contrast on the background (light on dark; never dark blue/black on black); never encode meaning by red-vs-green alone.',
    "",
    "Template catalog — proven scene patterns to imitate (id: title, sliders). Compose scenes in their spirit; do not reference template ids inside the scene JSON:",
    ...catalog.map(catalogLine),
    "",
    "Example scene envelope:",
    JSON.stringify(EXAMPLE_SCENE_ENVELOPE),
    "Example patch envelope:",
    JSON.stringify(EXAMPLE_PATCH_ENVELOPE),
    "Example artifact envelope:",
    JSON.stringify(EXAMPLE_ARTIFACT_ENVELOPE),
    "Example explain envelope:",
    JSON.stringify(EXAMPLE_EXPLAIN_ENVELOPE),
    ...(pythonEnabled ? ["Example python envelope:", JSON.stringify(EXAMPLE_PYTHON_ENVELOPE)] : []),
  ].join("\n");
}

export type RouteIntent = "scene" | "patch" | "explain" | "clarify";

export interface UserTurnInput {
  readonly prompt: string;
  readonly currentScene: Scene | null;
  /** Current artifact outline for artifact-patch addressing; optional. */
  readonly currentArtifact?: Artifact | null;
  readonly sliderValues: Readonly<Record<string, number>> | null;
  readonly templateHint: string | null;
  readonly intent: RouteIntent | null;
}

const INTENT_LINES: Readonly<Record<RouteIntent, string>> = {
  scene: 'Routing hint: this looks like a request for a new scene (kind "scene").',
  patch: 'Routing hint: this looks like an edit to the current scene (kind "patch").',
  explain: 'Routing hint: this looks like a question to answer in words (kind "explain").',
  clarify: 'Routing hint: this may need a clarifying question (kind "clarify") if truly ambiguous.',
};

/** One user turn: request plus current scene, slider values and hints. */
export function buildUserTurn(input: UserTurnInput): string {
  const lines: string[] = [input.prompt];
  if (input.intent !== null) lines.push("", INTENT_LINES[input.intent]);
  if (input.templateHint !== null) {
    lines.push("", `Template hint: the "${input.templateHint}" pattern fits this request.`);
  }
  if (input.currentScene !== null) {
    lines.push("", "Current scene JSON:", JSON.stringify(input.currentScene));
  }
  const artifact = input.currentArtifact ?? null;
  if (artifact !== null) {
    lines.push("", artifactOutline(artifact));
  }
  if (input.sliderValues !== null && Object.keys(input.sliderValues).length > 0) {
    lines.push("", `Current slider values: ${JSON.stringify(input.sliderValues)}`);
  }
  return lines.join("\n");
}

/** Repair turn: hand the model its own output plus every validation issue. */
export function buildRepairTurn(
  issues: readonly { readonly path: string; readonly message: string }[],
): string {
  const listed = issues.map((entry) => `- ${entry.path}: ${entry.message}`).join("\n");
  const hints = repairHints(issues);
  return [
    "Your previous envelope failed validation:",
    listed,
    ...hints,
    "Reply with one corrected envelope JSON object only. Fix every issue; keep everything that was already right.",
  ].join("\n");
}
