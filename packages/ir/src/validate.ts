import { sceneSchema, type NumericValue, type Scene } from "./schema.js";

export type SceneIssueCode =
  | "schema"
  | "duplicate_id"
  | "unknown_param"
  | "unknown_target"
  | "unknown_child"
  | "param_range"
  | "keyframe_order"
  | "keyframe_out_of_range";

export interface SceneIssue {
  code: SceneIssueCode;
  path: string;
  message: string;
}

/** Named error for invalid scenes; carries every issue found, not just the first. */
export class SceneValidationError extends Error {
  readonly code = "scene_validation_failed" as const;
  readonly issues: readonly SceneIssue[];

  constructor(issues: readonly SceneIssue[]) {
    super(
      `Invalid scene (${issues.length} issue${issues.length === 1 ? "" : "s"}): ` +
        issues.map((i) => `${i.path}: ${i.message}`).join("; "),
    );
    this.name = "SceneValidationError";
    this.issues = issues;
  }
}

export type ValidationResult =
  | { ok: true; scene: Scene }
  | { ok: false; error: SceneValidationError };

function paramRefs(value: NumericValue, path: string, out: { id: string; path: string }[]): void {
  if (typeof value === "object") out.push({ id: value.param, path });
}

/** Semantic checks Zod cannot express: id uniqueness and cross-references. */
function semanticIssues(scene: Scene): SceneIssue[] {
  const issues: SceneIssue[] = [];
  const seen = new Map<string, string>();
  const claim = (id: string, path: string): void => {
    const first = seen.get(id);
    if (first !== undefined) {
      issues.push({
        code: "duplicate_id",
        path,
        message: `duplicate id "${id}" (first at ${first})`,
      });
    } else {
      seen.set(id, path);
    }
  };

  scene.parameters.forEach((p, i) => {
    claim(p.id, `parameters[${i}]`);
    if (p.min >= p.max) {
      issues.push({
        code: "param_range",
        path: `parameters[${i}]`,
        message: `parameter "${p.id}" has min >= max (${p.min} >= ${p.max})`,
      });
    } else if (p.default < p.min || p.default > p.max) {
      issues.push({
        code: "param_range",
        path: `parameters[${i}].default`,
        message: `parameter "${p.id}" default ${p.default} outside [${p.min}, ${p.max}]`,
      });
    }
  });
  scene.nodes.forEach((n, i) => claim(n.id, `nodes[${i}]`));
  scene.timeline.tracks.forEach((t, i) => claim(t.id, `timeline.tracks[${i}]`));

  const paramIds = new Set(scene.parameters.map((p) => p.id));
  const nodeIds = new Set(scene.nodes.map((n) => n.id));
  const refs: { id: string; path: string }[] = [];

  scene.nodes.forEach((node, i) => {
    if (node.kind === "group") {
      node.childIds.forEach((childId, j) => {
        if (!nodeIds.has(childId)) {
          issues.push({
            code: "unknown_child",
            path: `nodes[${i}].childIds[${j}]`,
            message: `group "${node.id}" references unknown node "${childId}"`,
          });
        }
      });
    }
    if (node.kind === "circle") paramRefs(node.radius, `nodes[${i}].radius`, refs);
    if (node.kind === "text" || node.kind === "tex") {
      paramRefs(node.fontSize, `nodes[${i}].fontSize`, refs);
    }
  });

  scene.timeline.tracks.forEach((track, i) => {
    if (!nodeIds.has(track.targetId)) {
      issues.push({
        code: "unknown_target",
        path: `timeline.tracks[${i}].targetId`,
        message: `track "${track.id}" targets unknown node "${track.targetId}"`,
      });
    }
    let previous = -Infinity;
    track.keyframes.forEach((kf, j) => {
      const path = `timeline.tracks[${i}].keyframes[${j}]`;
      if (kf.time < previous) {
        issues.push({ code: "keyframe_order", path, message: "keyframes must be sorted by time" });
      }
      if (kf.time > scene.timeline.duration) {
        issues.push({
          code: "keyframe_out_of_range",
          path,
          message: `keyframe at ${kf.time}s exceeds timeline duration ${scene.timeline.duration}s`,
        });
      }
      previous = kf.time;
      paramRefs(kf.value, `${path}.value`, refs);
    });
  });

  for (const ref of refs) {
    if (!paramIds.has(ref.id)) {
      issues.push({
        code: "unknown_param",
        path: ref.path,
        message: `reference to undeclared parameter "${ref.id}"`,
      });
    }
  }
  return issues;
}

/** Validate unknown input (LLM output, file, patch result). Never throws. */
export function validateScene(input: unknown): ValidationResult {
  const parsed = sceneSchema.safeParse(input);
  if (!parsed.success) {
    const issues: SceneIssue[] = parsed.error.issues.map((issue) => ({
      code: "schema",
      path: issue.path.length === 0 ? "$" : issue.path.join("."),
      message: issue.message,
    }));
    return { ok: false, error: new SceneValidationError(issues) };
  }
  const issues = semanticIssues(parsed.data);
  if (issues.length > 0) return { ok: false, error: new SceneValidationError(issues) };
  return { ok: true, scene: parsed.data };
}

/** Validate or throw SceneValidationError. */
export function parseScene(input: unknown): Scene {
  const result = validateScene(input);
  if (!result.ok) throw result.error;
  return result.scene;
}
