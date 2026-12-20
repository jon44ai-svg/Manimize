import { AUTO_FIX_DEFAULTS, GENERATION_LIMITS } from "../config.js";
import { resolveIdAlias } from "./auto-fix-alias.js";
import { idsOf } from "./auto-fix-ids.js";
import { AUTO_FIX_KINDS, type AutoFix } from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";

/**
 * Parameter-reference fixes for deterministic pre-repair: alias a
 * {param}/expression reference to the declared parameter it obviously
 * means, or declare the missing parameter as a slider so the scene
 * renders instead of failing semantic validation. Mutates the cloned
 * scene document; every change is appended to `fixes`.
 */

const EXPRESSION_KNOWN = new Set([
  "x",
  "pi",
  "e",
  "sin",
  "cos",
  "tan",
  "exp",
  "log",
  "sqrt",
  "abs",
  "min",
  "max",
  "pow",
]);
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Declare (or alias) every parameter a {param} ref / expression assumes. */
export function fixParameterReferences(scene: JsonObject, fixes: AutoFix[]): void {
  const parameters = scene["parameters"];
  if (!Array.isArray(parameters)) return;
  const declared = new Set(idsOf(parameters));
  const ensure = (id: string, path: string): string => {
    if (declared.has(id)) return id;
    const alias = resolveIdAlias(id, [...declared]);
    if (alias !== null) {
      fixes.push({
        kind: AUTO_FIX_KINDS.referenceRetargeted,
        path,
        message: `retargeted parameter reference "${id}" to "${alias}"`,
      });
      return alias;
    }
    if (ID_PATTERN.test(id) && parameters.length < GENERATION_LIMITS.maxParameters) {
      const seed = AUTO_FIX_DEFAULTS.declaredParameter;
      parameters.push({ id, label: id, kind: "number", ...seed });
      declared.add(id);
      fixes.push({
        kind: AUTO_FIX_KINDS.parameterDeclared,
        path,
        message: `declared missing parameter "${id}" as a slider (${seed.min}..${seed.max})`,
      });
    }
    return id;
  };
  const fixSlot = (holder: JsonObject, field: string, path: string): void => {
    const slot = holder[field];
    if (isObject(slot) && typeof slot["param"] === "string") {
      slot["param"] = ensure(slot["param"], path);
    }
  };
  const nodes = scene["nodes"];
  if (Array.isArray(nodes)) {
    nodes.forEach((node, index) => {
      if (!isObject(node)) return;
      fixSlot(node, "radius", `scene.nodes[${index}].radius`);
      fixSlot(node, "fontSize", `scene.nodes[${index}].fontSize`);
      if (node["kind"] === "plot" && typeof node["expression"] === "string") {
        for (const name of node["expression"].match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []) {
          if (!EXPRESSION_KNOWN.has(name)) ensure(name, `scene.nodes[${index}].expression`);
        }
      }
    });
  }
  const timeline = scene["timeline"];
  if (isObject(timeline) && Array.isArray(timeline["tracks"])) {
    timeline["tracks"].forEach((track, index) => {
      if (!isObject(track) || !Array.isArray(track["keyframes"])) return;
      track["keyframes"].forEach((keyframe, keyIndex) => {
        if (isObject(keyframe)) {
          fixSlot(
            keyframe,
            "value",
            `scene.timeline.tracks[${index}].keyframes[${keyIndex}].value`,
          );
        }
      });
    });
  }
}
