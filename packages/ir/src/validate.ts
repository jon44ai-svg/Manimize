import { sceneSchema, type Scene } from "./schema.js";
import { semanticIssues } from "./semantic.js";

export type SceneIssueCode =
  | "schema"
  | "duplicate_id"
  | "unknown_param"
  | "unknown_target"
  | "unknown_child"
  | "param_range"
  | "keyframe_order"
  | "keyframe_out_of_range"
  | "bad_expression"
  | "bad_range"
  | "cap_exceeded"
  | "length_mismatch";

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
