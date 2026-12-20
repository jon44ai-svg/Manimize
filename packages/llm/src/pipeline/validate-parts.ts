import { validateScene, type Scene } from "@manimize/ir";
import { PIPELINE_CONFIG } from "./config.js";
import {
  issue,
  type AutoFix,
  type GenerationEnvelope,
  type ValidateOptions,
  type ValidateResult,
  type ValidationIssue,
} from "./envelope.js";
import type { JsonObject } from "./json-value.js";
import { applyPatch } from "./patch.js";
import { validatePatchOps } from "./patch-ops.js";
import { autoFixScene } from "./scene-auto-fix.js";
import { sceneCapIssues } from "./scene-caps.js";

/**
 * Envelope validation parts: scene checking (deterministic pre-repair,
 * then ir validation + caps), patch application and text envelopes.
 * Dispatch and raw-text handling live in validate-output.ts.
 */

export function rejected(
  issues: readonly ValidationIssue[],
  autoFixes: readonly AutoFix[] = [],
): ValidateResult {
  return { ok: false, issues, autoFixes };
}

type CheckedScene =
  | { readonly scene: Scene; readonly autoFixes: readonly AutoFix[] }
  | { readonly issues: readonly ValidationIssue[]; readonly autoFixes: readonly AutoFix[] };

export function checkedScene(input: unknown, options: ValidateOptions): CheckedScene {
  const fixed = autoFixScene(input);
  const result = validateScene(fixed.scene);
  if (!result.ok) {
    return {
      autoFixes: fixed.autoFixes,
      issues: result.error.issues.map((entry) =>
        issue(
          entry.code === "bad_expression" ? "expression" : "scene",
          `scene.${entry.path}`,
          entry.message,
        ),
      ),
    };
  }
  const caps = sceneCapIssues(result.scene, options.expressionChecker);
  return caps.length > 0
    ? { issues: caps, autoFixes: fixed.autoFixes }
    : { scene: result.scene, autoFixes: fixed.autoFixes };
}

export function textEnvelope(kind: "explain" | "clarify", raw: JsonObject): ValidateResult {
  const text = raw["text"];
  if (typeof text !== "string" || text.trim() === "") {
    return rejected([issue("envelope", "text", `${kind} envelope needs non-empty text`)]);
  }
  if (text.length > PIPELINE_CONFIG.maxTextChars) {
    return rejected([
      issue("cap", "text", `text length ${text.length} over cap ${PIPELINE_CONFIG.maxTextChars}`),
    ]);
  }
  const envelope: GenerationEnvelope = { kind, text };
  return { ok: true, envelope, autoFixes: [] };
}

export function patchEnvelope(raw: JsonObject, options: ValidateOptions): ValidateResult {
  const base: unknown = options.repairBaseScene ?? options.currentScene;
  if (base === null || base === undefined) {
    return rejected([
      issue("missing_scene", "ops", "patch envelope but there is no current scene to patch"),
    ]);
  }
  const opsResult = validatePatchOps(raw["ops"]);
  if (!opsResult.ok) {
    return rejected(opsResult.issues.map((entry) => issue("patch", entry.path, entry.message)));
  }
  const note = raw["note"];
  if (note !== undefined && typeof note !== "string") {
    return rejected([issue("envelope", "note", "note must be a string when present")]);
  }
  const applied = applyPatch(base, opsResult.ops);
  if (!applied.ok) {
    return rejected([
      issue(
        "patch_apply",
        `ops[${applied.error.opIndex}]${applied.error.path}`,
        `${applied.error.code}: ${applied.error.message}`,
      ),
    ]);
  }
  const checked = checkedScene(applied.doc, options);
  if ("issues" in checked) return rejected(checked.issues, checked.autoFixes);
  return {
    ok: true,
    autoFixes: checked.autoFixes,
    envelope: {
      kind: "patch",
      ops: opsResult.ops,
      note: typeof note === "string" ? note : null,
      scene: checked.scene,
    },
  };
}
