import { fixNodeWave4Fields, fixSceneWave4Fields } from "./auto-fix-3d.js";
import { fillNodeDefaults, fillSceneDefaults, fixParameterRanges } from "./auto-fix-defaults.js";
import { idsOf, renameDuplicateIds } from "./auto-fix-ids.js";
import { fixParameterReferences } from "./auto-fix-params.js";
import { fixChildren, fixTracks } from "./auto-fix-tracks.js";
import type { AutoFix } from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";

/**
 * Deterministic pre-repair of a parsed scene document, run before
 * validation (and therefore before any LLM repair call): fill required
 * defaults, rename duplicate ids, retarget obvious id aliases, drop
 * tracks/children pointing at unknown nodes, declare parameters that
 * references assume, and normalize keyframes/easings. The input is
 * cloned, never mutated; anything not unambiguously fixable is left for
 * validation to report. This is what turns Jo's 2026-12-20 unknown
 * track-target failures into a rendered scene with a logged auto-fix.
 */

export interface SceneAutoFixResult {
  readonly scene: unknown;
  readonly autoFixes: readonly AutoFix[];
}

/** Auto-fix one scene document (unknown in, unknown out; never throws). */
export function autoFixScene(input: unknown): SceneAutoFixResult {
  if (!isObject(input)) return { scene: input, autoFixes: [] };
  const scene: JsonObject = structuredClone(input);
  const fixes: AutoFix[] = [];
  fillSceneDefaults(scene, fixes);
  fixSceneWave4Fields(scene, fixes);
  const nodes = Array.isArray(scene["nodes"]) ? scene["nodes"] : [];
  const parameters = Array.isArray(scene["parameters"]) ? scene["parameters"] : [];
  // Kind aliases first, so node defaults apply to the canonical kind.
  fixNodeWave4Fields(nodes, fixes);
  fillNodeDefaults(nodes, fixes);
  fixParameterRanges(parameters, fixes);
  renameDuplicateIds(scene, fixes);
  const nodeIds = idsOf(nodes);
  fixChildren(nodes, nodeIds, fixes);
  fixTracks(scene, nodeIds, fixes);
  fixParameterReferences(scene, fixes);
  return { scene, autoFixes: fixes };
}
