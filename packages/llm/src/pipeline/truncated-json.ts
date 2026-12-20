/**
 * Truncation salvage: close open strings/brackets in cut-off JSON
 * (finish=length output, streamed partials). Split from salvage-json.ts
 * so partial.ts and extract-json.ts share one implementation.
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

