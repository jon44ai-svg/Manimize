import { GENERATION_LIMITS } from "../config.js";
import {
  AUTO_FIX_KINDS,
  issue,
  type AutoFix,
  type ValidateOptions,
  type ValidateResult,
} from "./envelope.js";
import { extractJson } from "./extract-json.js";
import { isObject, type JsonObject } from "./json-value.js";
import { checkedScene, patchEnvelope, rejected, textEnvelope } from "./validate-parts.js";
import { pythonEnvelope } from "./validate-python.js";
import { artifactEnvelope } from "./validate-artifact.js";
import { artifactPatchEnvelope } from "./validate-artifact-patch.js";

/**
 * Envelope validation: untrusted model output in, typed envelope or a full
 * issue list out. Deterministic pre-repair (scene-auto-fix.ts) runs before
 * ir validateScene + generation caps, so obvious id/default mistakes never
 * reach an LLM repair call; every fix applied is reported in autoFixes.
 * Patches apply to the repair base scene when repairing, else the current
 * scene, and the result is auto-fixed and validated the same way.
 * Never throws.
 */

export { extractJson } from "./extract-json.js";
export type { ExtractResult } from "./extract-json.js";

const ENVELOPE_KINDS = new Set([
  "scene",
  "patch",
  "explain",
  "clarify",
  "python",
  "artifact",
  "artifact-patch",
]);

const ARTIFACT_OPS = new Set([
  "add-diagram",
  "add-text",
  "edit-text",
  "edit-diagram",
  "remove-block",
  "move-block",
  "set-title",
  "set-artifact-prompt",
]);

/** Kind as written, case-insensitively, or inferred from the shape. */
function envelopeKind(input: JsonObject): { kind: string | null; inferred: boolean } {
  const raw = input["kind"];
  if (typeof raw === "string" && ENVELOPE_KINDS.has(raw.toLowerCase())) {
    return { kind: raw.toLowerCase(), inferred: raw !== raw.toLowerCase() };
  }
  if (isObject(input["scene"]) || Array.isArray(input["nodes"])) {
    return { kind: "scene", inferred: true };
  }
  if (isObject(input["artifact"]) && Array.isArray(input["artifact"]["blocks"])) {
    return { kind: "artifact", inferred: true };
  }
  if (Array.isArray(input["ops"])) {
    const first: unknown = input["ops"][0];
    if (isObject(first) && typeof first["op"] === "string" && ARTIFACT_OPS.has(first["op"])) {
      return { kind: "artifact-patch", inferred: true };
    }
    return { kind: "patch", inferred: true };
  }
  if (typeof input["code"] === "string") return { kind: "python", inferred: true };
  return { kind: null, inferred: false };
}

function withKindFix(result: ValidateResult, inferred: boolean): ValidateResult {
  if (!inferred) return result;
  const fix: AutoFix = {
    kind: AUTO_FIX_KINDS.defaultFilled,
    path: "kind",
    message: "inferred the envelope kind from its shape",
  };
  return { ...result, autoFixes: [fix, ...result.autoFixes] };
}

/** Validate an already-parsed envelope value. */
export function validateEnvelope(input: unknown, options: ValidateOptions): ValidateResult {
  if (!isObject(input)) {
    return rejected([issue("envelope", "$", "envelope must be a JSON object")]);
  }
  const { kind, inferred } = envelopeKind(input);
  if (kind === "scene") {
    const sceneDoc: unknown = isObject(input["scene"]) ? input["scene"] : input;
    const checked = checkedScene(sceneDoc, options);
    if ("issues" in checked)
      return withKindFix(rejected(checked.issues, checked.autoFixes), inferred);
    return withKindFix(
      { ok: true, envelope: { kind: "scene", scene: checked.scene }, autoFixes: checked.autoFixes },
      inferred,
    );
  }
  if (kind === "patch") return withKindFix(patchEnvelope(input, options), inferred);
  if (kind === "artifact") return withKindFix(artifactEnvelope(input, options), inferred);
  if (kind === "artifact-patch") {
    return withKindFix(artifactPatchEnvelope(input, options), inferred);
  }
  if (kind === "python") return withKindFix(pythonEnvelope(input), inferred);
  if (kind === "explain" || kind === "clarify") return textEnvelope(kind, input);
  return rejected([
    issue(
      "envelope",
      "kind",
      `kind must be "scene", "patch", "explain", "clarify", "python", "artifact" or "artifact-patch", got ${JSON.stringify(input["kind"])}`,
    ),
  ]);
}

/** Validate raw model text: byte cap, JSON salvage, then envelope checks. */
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
  const result = validateEnvelope(extracted.value, options);
  return { ...result, autoFixes: [...extracted.autoFixes, ...result.autoFixes] };
}
