import { FORBIDDEN_KEYS, isObject, parseArrayIndex } from "./json-value.js";

export type PatchErrorCode =
  | "invalid_pointer"
  | "path_not_found"
  | "index_out_of_range"
  | "test_failed"
  | "invalid_op"
  | "move_into_own_child"
  | "forbidden_key";

/** Pointer-addressed read/write/remove over a mutable (cloned) document. */

export interface Failure {
  readonly code: PatchErrorCode;
  readonly message: string;
}

export function fail(code: PatchErrorCode, message: string): Failure {
  return { code, message };
}

export type StepResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly failure: Failure };

/** Read the value at tokens, or explain why it cannot be read. */
export function readAt(doc: unknown, tokens: readonly string[]): StepResult {
  let current: unknown = doc;
  for (const token of tokens) {
    if (Array.isArray(current)) {
      const index = parseArrayIndex(token);
      if (index === null || index >= current.length) {
        return { ok: false, failure: fail("index_out_of_range", `no element at "${token}"`) };
      }
      current = current[index];
    } else if (isObject(current)) {
      if (!Object.hasOwn(current, token)) {
        return { ok: false, failure: fail("path_not_found", `no member "${token}"`) };
      }
      current = current[token];
    } else {
      return { ok: false, failure: fail("path_not_found", `cannot descend into "${token}"`) };
    }
  }
  return { ok: true, value: current };
}

/** Mutate the (already cloned) doc: set tokens to value, inserting into arrays. */
export function writeAt(
  doc: unknown,
  tokens: readonly string[],
  value: unknown,
  mode: "add" | "replace",
): StepResult {
  if (tokens.length === 0) return { ok: true, value };
  const parentTokens = tokens.slice(0, -1);
  const last = tokens[tokens.length - 1];
  if (last === undefined) return { ok: false, failure: fail("invalid_pointer", "empty token") };
  if (FORBIDDEN_KEYS.has(last)) {
    return { ok: false, failure: fail("forbidden_key", `key "${last}" is not allowed`) };
  }
  const parent = readAt(doc, parentTokens);
  if (!parent.ok) return parent;
  if (Array.isArray(parent.value)) {
    if (last === "-" && mode === "add") {
      parent.value.push(value);
      return { ok: true, value: doc };
    }
    const index = parseArrayIndex(last);
    const limit = mode === "add" ? parent.value.length : parent.value.length - 1;
    if (index === null || index > limit) {
      return { ok: false, failure: fail("index_out_of_range", `no element at "${last}"`) };
    }
    if (mode === "add") parent.value.splice(index, 0, value);
    else parent.value[index] = value;
    return { ok: true, value: doc };
  }
  if (isObject(parent.value)) {
    if (mode === "replace" && !Object.hasOwn(parent.value, last)) {
      return { ok: false, failure: fail("path_not_found", `no member "${last}"`) };
    }
    parent.value[last] = value;
    return { ok: true, value: doc };
  }
  return { ok: false, failure: fail("path_not_found", `parent of "${last}" is not a container`) };
}

export function removeAt(doc: unknown, tokens: readonly string[]): StepResult {
  if (tokens.length === 0) return { ok: true, value: null };
  const last = tokens[tokens.length - 1];
  if (last === undefined) return { ok: false, failure: fail("invalid_pointer", "empty token") };
  const parent = readAt(doc, tokens.slice(0, -1));
  if (!parent.ok) return parent;
  if (Array.isArray(parent.value)) {
    const index = parseArrayIndex(last);
    if (index === null || index >= parent.value.length) {
      return { ok: false, failure: fail("index_out_of_range", `no element at "${last}"`) };
    }
    parent.value.splice(index, 1);
    return { ok: true, value: doc };
  }
  if (isObject(parent.value) && Object.hasOwn(parent.value, last)) {
    delete parent.value[last];
    return { ok: true, value: doc };
  }
  return { ok: false, failure: fail("path_not_found", `no member "${last}"`) };
}
