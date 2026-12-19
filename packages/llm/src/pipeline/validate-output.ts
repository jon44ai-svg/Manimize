import { validateScene, type Scene } from "@manimize/ir";
import { GENERATION_LIMITS } from "../config.js";
import { PIPELINE_CONFIG } from "./config.js";
import {
  issue,
  type GenerationEnvelope,
  type ValidateOptions,
  type ValidateResult,
  type ValidationIssue,
} from "./envelope.js";
import { extractJson } from "./extract-json.js";
import { isObject } from "./json-value.js";
import { applyPatch } from "./patch.js";
import { validatePatchOps } from "./patch-ops.js";
import { sceneCapIssues } from "./scene-caps.js";

/**
 * Envelope validation: untrusted model output in, typed envelope or a full
 * issue list out. Scenes go through ir validateScene plus generation caps;
 * patches are applied to the current scene and the result validated the
 * same way. Never throws.
 */

export { extractJson } from "./extract-json.js";
export type { ExtractResult } from "./extract-json.js";

function rejected(issues: readonly ValidationIssue[]): ValidateResult {
  return { ok: false, issues };
}

function checkedScene(
  input: unknown,
  options: ValidateOptions,
): { readonly scene: Scene } | { readonly issues: readonly ValidationIssue[] } {
  const result = validateScene(input);
  if (!result.ok) {
    return {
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
  return caps.length > 0 ? { issues: caps } : { scene: result.scene };
}

function textEnvelope(kind: "explain" | "clarify", raw: Record<string, unknown>): ValidateResult {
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
  return { ok: true, envelope };
}

function pythonEnvelope(raw: Record<string, unknown>): ValidateResult {
  const code = raw["code"];
  if (typeof code !== "string" || code.trim() === "") {
    return rejected([issue("envelope", "code", "python envelope needs non-empty code")]);
  }
  if (code.length > PIPELINE_CONFIG.maxPythonCodeChars) {
    return rejected([
      issue(
        "cap",
        "code",
        `code length ${code.length} over cap ${PIPELINE_CONFIG.maxPythonCodeChars}`,
      ),
    ]);
  }
  const note = raw["note"];
  if (note !== undefined && typeof note !== "string") {
    return rejected([issue("envelope", "note", "note must be a string when present")]);
  }
  return {
    ok: true,
    envelope: { kind: "python", code, note: typeof note === "string" ? note : null },
  };
}

function patchEnvelope(raw: Record<string, unknown>, options: ValidateOptions): ValidateResult {
  if (options.currentScene === null) {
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
  const applied = applyPatch(options.currentScene, opsResult.ops);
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
  if ("issues" in checked) return rejected(checked.issues);
  return {
    ok: true,
    envelope: {
      kind: "patch",
      ops: opsResult.ops,
      note: typeof note === "string" ? note : null,
      scene: checked.scene,
    },
  };
}

/** Validate an already-parsed envelope value. */
export function validateEnvelope(input: unknown, options: ValidateOptions): ValidateResult {
  if (!isObject(input)) {
    return rejected([issue("envelope", "$", "envelope must be a JSON object")]);
  }
  const kind = input["kind"];
  if (kind === "scene") {
    const checked = checkedScene(input["scene"], options);
    if ("issues" in checked) return rejected(checked.issues);
    return { ok: true, envelope: { kind: "scene", scene: checked.scene } };
  }
  if (kind === "patch") return patchEnvelope(input, options);
  if (kind === "python") return pythonEnvelope(input);
  if (kind === "explain" || kind === "clarify") return textEnvelope(kind, input);
  return rejected([
    issue(
      "envelope",
      "kind",
      `kind must be "scene", "patch", "explain", "clarify" or "python", got ${JSON.stringify(kind)}`,
    ),
  ]);
}

/** Validate raw model text: byte cap, JSON extraction, then envelope checks. */
export function validateRawOutput(text: string, options: ValidateOptions): ValidateResult {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > GENERATION_LIMITS.maxSceneJsonBytes) {
    return rejected([
      issue(
        "cap",
        "$",
        `output is ${bytes} bytes, over the cap of ${GENERATION_LIMITS.maxSceneJsonBytes}`,
      ),
    ]);
  }
  const extracted = extractJson(text);
  if (!extracted.ok) return rejected(extracted.issues);
  return validateEnvelope(extracted.value, options);
}
