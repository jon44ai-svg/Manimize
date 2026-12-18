import type { PatchOp } from "./envelope.js";
import { deepEqual, parsePointer } from "./json-value.js";
import {
  fail,
  readAt,
  removeAt,
  writeAt,
  type PatchErrorCode,
  type StepResult,
} from "./patch-access.js";

export type { PatchErrorCode } from "./patch-access.js";

export { parsePointer } from "./json-value.js";

/**
 * RFC 6902 JSON Patch, pure: applyPatch never mutates its input document.
 * Failures are typed values, not throws, so the repair loop can feed the
 * exact op/path back to the model.
 */

export interface PatchError {
  readonly code: PatchErrorCode;
  readonly opIndex: number;
  readonly path: string;
  readonly message: string;
}

export type PatchResult =
  | { readonly ok: true; readonly doc: unknown }
  | { readonly ok: false; readonly error: PatchError };

function applyOp(doc: unknown, op: PatchOp): StepResult {
  const tokens = parsePointer(op.path);
  if (tokens === null) {
    return { ok: false, failure: fail("invalid_pointer", `bad pointer "${op.path}"`) };
  }
  if (op.op === "add") return writeAt(doc, tokens, structuredClone(op.value), "add");
  if (op.op === "replace") {
    const existing = readAt(doc, tokens);
    if (!existing.ok) return existing;
    return writeAt(doc, tokens, structuredClone(op.value), "replace");
  }
  if (op.op === "remove") {
    const existing = readAt(doc, tokens);
    if (!existing.ok) return existing;
    return removeAt(doc, tokens);
  }
  if (op.op === "test") {
    const existing = readAt(doc, tokens);
    if (!existing.ok) return existing;
    return deepEqual(existing.value, op.value)
      ? { ok: true, value: doc }
      : { ok: false, failure: fail("test_failed", `value at "${op.path}" does not match`) };
  }
  const fromTokens = parsePointer(op.from);
  if (fromTokens === null) {
    return { ok: false, failure: fail("invalid_pointer", `bad pointer "${op.from}"`) };
  }
  if (
    op.op === "move" &&
    tokens.length > fromTokens.length &&
    fromTokens.every((token, i) => tokens[i] === token)
  ) {
    return {
      ok: false,
      failure: fail("move_into_own_child", `cannot move "${op.from}" into its own child`),
    };
  }
  const source = readAt(doc, fromTokens);
  if (!source.ok) return source;
  const carried = structuredClone(source.value);
  const afterRemove: StepResult =
    op.op === "move" ? removeAt(doc, fromTokens) : { ok: true, value: doc };
  if (!afterRemove.ok) return afterRemove;
  return writeAt(afterRemove.value, tokens, carried, "add");
}

/** Apply ops in order to a deep clone of doc; first failure stops the patch. */
export function applyPatch(doc: unknown, ops: readonly PatchOp[]): PatchResult {
  let current: unknown = structuredClone(doc);
  for (const [opIndex, op] of ops.entries()) {
    const step = applyOp(current, op);
    if (!step.ok) {
      return {
        ok: false,
        error: { code: step.failure.code, opIndex, path: op.path, message: step.failure.message },
      };
    }
    current = step.value;
  }
  return { ok: true, doc: current };
}
