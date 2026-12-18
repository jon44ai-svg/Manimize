import type { Scene } from "@manimize/ir";
import type { ValidateOptions } from "./envelope.js";
import { validateEnvelope, validateRawOutput } from "./validate-output.js";

/**
 * Streaming partial render: try to recover a valid scene from incomplete
 * streamed JSON. Only a scene that passes full validation is ever returned,
 * so the stage never renders garbage mid-stream.
 */

/** Drop a trailing incomplete member: ",\"key\":" / ",\"key\"" / ",". */
function trimDanglingFragment(text: string): string {
  let trimmed = text.trimEnd();
  for (;;) {
    const dangling = /,\s*"(?:[^"\\]|\\.)*"\s*:?\s*$/.exec(trimmed);
    if (dangling !== null && dangling.index > 0) {
      trimmed = trimmed.slice(0, dangling.index).trimEnd();
      continue;
    }
    if (trimmed.endsWith(",")) {
      trimmed = trimmed.slice(0, -1).trimEnd();
      continue;
    }
    return trimmed;
  }
}

/**
 * Close open strings/brackets in truncated JSON. Returns null when the
 * truncation point is unrecoverable (mid-escape, or a dangling key/colon/
 * comma that closing brackets cannot fix).
 */
export function closeTruncatedJson(text: string): string | null {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (const char of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{" || char === "[") stack.push(char);
    else if (char === "}" || char === "]") {
      const open = stack.pop();
      if (open === undefined || (char === "}") !== (open === "{")) return null;
    }
  }
  if (escaped) return null;
  let closed = text;
  if (inString) closed += '"';
  closed = trimDanglingFragment(closed);
  const tail = closed.trimEnd();
  if (tail.endsWith(":") || tail.endsWith("{") || tail.endsWith("[")) return null;
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    closed += stack[i] === "{" ? "}" : "]";
  }
  return closed;
}

/**
 * Best-effort scene from accumulated streamed text: exact parse first,
 * then bracket-closed truncation. Null when neither validates.
 */
export function extractPartialScene(text: string, options: ValidateOptions): Scene | null {
  const exact = validateRawOutput(text, options);
  if (exact.ok && (exact.envelope.kind === "scene" || exact.envelope.kind === "patch")) {
    return exact.envelope.scene;
  }
  const first = text.indexOf("{");
  if (first < 0) return null;
  const closed = closeTruncatedJson(text.slice(first));
  if (closed === null) return null;
  try {
    const value: unknown = JSON.parse(closed);
    const result = validateEnvelope(value, options);
    if (result.ok && (result.envelope.kind === "scene" || result.envelope.kind === "patch")) {
      return result.envelope.scene;
    }
  } catch {
    return null;
  }
  return null;
}
