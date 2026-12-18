import { PIPELINE_CONFIG } from "./config.js";
import type { PatchOp } from "./envelope.js";
import { isObject, parsePointer } from "./json-value.js";

export interface PatchOpsIssue {
  readonly path: string;
  readonly message: string;
}

export type PatchOpsResult =
  | { readonly ok: true; readonly ops: readonly PatchOp[] }
  | { readonly ok: false; readonly issues: readonly PatchOpsIssue[] };

const OP_NAMES = new Set(["add", "remove", "replace", "move", "copy", "test"]);

/** Structural validation of untrusted ops (shape only; applyPatch checks paths). */
export function validatePatchOps(input: unknown): PatchOpsResult {
  if (!Array.isArray(input)) {
    return { ok: false, issues: [{ path: "ops", message: "ops must be an array" }] };
  }
  if (input.length === 0 || input.length > PIPELINE_CONFIG.maxPatchOps) {
    return {
      ok: false,
      issues: [
        { path: "ops", message: `ops must contain 1..${PIPELINE_CONFIG.maxPatchOps} operations` },
      ],
    };
  }
  const issues: PatchOpsIssue[] = [];
  const ops: PatchOp[] = [];
  input.forEach((raw, i) => {
    const at = `ops[${i}]`;
    if (!isObject(raw)) {
      issues.push({ path: at, message: "op must be an object" });
      return;
    }
    const name = raw["op"];
    const path = raw["path"];
    if (typeof name !== "string" || !OP_NAMES.has(name)) {
      issues.push({ path: `${at}.op`, message: `unknown op ${JSON.stringify(name)}` });
      return;
    }
    if (typeof path !== "string" || parsePointer(path) === null) {
      issues.push({ path: `${at}.path`, message: "path must be a JSON Pointer string" });
      return;
    }
    if (name === "remove") ops.push({ op: "remove", path });
    else if (name === "move" || name === "copy") {
      const from = raw["from"];
      if (typeof from !== "string" || parsePointer(from) === null) {
        issues.push({ path: `${at}.from`, message: "from must be a JSON Pointer string" });
        return;
      }
      ops.push({ op: name, path, from });
    } else if (Object.hasOwn(raw, "value")) {
      ops.push({
        op: name === "add" ? "add" : name === "replace" ? "replace" : "test",
        path,
        value: raw["value"],
      });
    } else {
      issues.push({ path: `${at}.value`, message: `${name} requires a value` });
    }
  });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, ops };
}
