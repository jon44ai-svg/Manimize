/**
 * Structural envelope validation for the eval harness. Intentionally
 * self-contained (no @manimize/llm import): it checks the generation
 * envelope contract from docs/M2-CONTRACT.md plus authoring-IR shape,
 * not full semantic validity (the pipeline's validator owns that).
 */
import type { GenerationCase } from "./eval-cases.js";
import { checkWave4Task } from "./eval-wave4-scoring.js";

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const NODE_KINDS = new Set([
  "group",
  "axes",
  "plot",
  "vector",
  "circle",
  "line",
  "text",
  "tex",
  "axes3d",
  "surface3d",
  "points3d",
  "line3d",
  "vector3d",
  "curve3d",
  "solid3d",
]);

/** Parse raw model text (fenced or bare JSON) into an envelope, or null. */
export function parseEnvelope(text: string): Json | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(candidate.slice(start, end + 1));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function sceneProblems(scene: unknown): string[] {
  if (!isRecord(scene)) return ["scene is not an object"];
  const problems: string[] = [];
  if (scene["version"] !== 1) problems.push("scene.version is not 1");
  if (typeof scene["id"] !== "string" || scene["id"] === "") problems.push("scene.id missing");
  if (typeof scene["title"] !== "string" || scene["title"] === "")
    problems.push("scene.title missing");
  const size = scene["size"];
  if (!isRecord(size) || typeof size["width"] !== "number" || typeof size["height"] !== "number") {
    problems.push("scene.size missing width/height");
  }
  const timeline = scene["timeline"];
  if (!isRecord(timeline) || typeof timeline["duration"] !== "number") {
    problems.push("scene.timeline.duration missing");
  }
  if (!Array.isArray(scene["parameters"])) problems.push("scene.parameters is not an array");
  const nodes = scene["nodes"];
  if (!Array.isArray(nodes) || nodes.length === 0) {
    problems.push("scene.nodes is empty");
    return problems;
  }
  const ids = new Set<string>();
  for (const node of nodes) {
    if (!isRecord(node) || typeof node["id"] !== "string" || typeof node["kind"] !== "string") {
      problems.push("node missing id/kind");
      continue;
    }
    if (!NODE_KINDS.has(node["kind"])) problems.push(`unknown node kind ${node["kind"]}`);
    if (ids.has(node["id"])) problems.push(`duplicate node id ${node["id"]}`);
    ids.add(node["id"]);
  }
  return problems;
}

function patchProblems(ops: unknown): string[] {
  if (!Array.isArray(ops) || ops.length === 0) return ["patch ops empty"];
  const problems: string[] = [];
  for (const op of ops) {
    const addressed =
      isRecord(op) &&
      (typeof op["path"] === "string" ||
        typeof op["blockId"] === "string" ||
        typeof op["title"] === "string" ||
        typeof op["artifactPrompt"] === "string");
    if (!isRecord(op) || typeof op["op"] !== "string" || !addressed) {
      problems.push("patch op missing op/path");
    }
  }
  return problems;
}

function artifactProblems(artifact: unknown): string[] {
  if (!isRecord(artifact)) return ["artifact is not an object"];
  const blocks = artifact["blocks"];
  if (!Array.isArray(blocks) || blocks.length === 0) return ["artifact.blocks is empty"];
  const problems: string[] = [];
  let diagrams = 0;
  for (const block of blocks) {
    if (!isRecord(block) || typeof block["id"] !== "string") {
      problems.push("artifact block missing id");
      continue;
    }
    if (block["kind"] === "diagram") {
      diagrams += 1;
      problems.push(...sceneProblems(block["scene"]));
    } else if (block["kind"] === "text") {
      if (typeof block["markdown"] !== "string") problems.push("text block missing markdown");
      if (block["narration"] !== undefined && typeof block["narration"] !== "string") {
        problems.push("text block narration is not a string");
      }
    } else {
      problems.push(`unknown artifact block kind ${String(block["kind"])}`);
    }
  }
  if (diagrams === 0) problems.push("artifact has no diagram block");
  return problems;
}

/** Problems for one case; empty array means pass. */
export function checkEnvelope(testCase: GenerationCase, envelope: Json | null): string[] {
  if (envelope === null) return ["response is not a JSON envelope"];
  const kind = envelope["kind"];
  const problems: string[] = [];
  if (typeof kind !== "string" || !testCase.expectedKinds.some((expected) => expected === kind)) {
    problems.push(`kind ${String(kind)} not in [${testCase.expectedKinds.join(", ")}]`);
  }
  if (kind === "scene") problems.push(...sceneProblems(envelope["scene"]));
  if (kind === "patch") problems.push(...patchProblems(envelope["ops"]));
  if (kind === "artifact") problems.push(...artifactProblems(envelope["artifact"]));
  if (kind === "artifact-patch") problems.push(...patchProblems(envelope["ops"]));
  if ((kind === "explain" || kind === "clarify") && typeof envelope["text"] !== "string") {
    problems.push(`${kind} envelope missing text`);
  }
  const haystack = JSON.stringify(envelope).toLowerCase();
  if (!testCase.keywords.some((keyword) => haystack.includes(keyword))) {
    problems.push(`none of keywords [${testCase.keywords.join(", ")}] in envelope`);
  }
  if (testCase.wave4TaskId !== null) {
    problems.push(...checkWave4Task(testCase.wave4TaskId, JSON.stringify(envelope)));
  }
  return problems;
}
