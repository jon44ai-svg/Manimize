/**
 * Deterministic JSON salvage for raw model text: the string-aware
 * transforms extract-json.ts tries before declaring output invalid, so a
 * trailing comma or raw control character never costs an LLM repair call.
 * Every transform is pure text-in/text-out and reports whether it
 * changed anything, so callers can log exactly what was auto-fixed.
 */

/** First balanced {...} starting at `start`, string-aware; null if none. */
export function balancedObject(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (char === undefined) break;
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export interface SalvageTransform {
  readonly text: string;
  readonly changed: boolean;
}

/** Remove commas directly before } or ], outside strings. */
export function stripTrailingCommas(text: string): SalvageTransform {
  let out = "";
  let inString = false;
  let escaped = false;
  let changed = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === undefined) break;
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    if (char === ",") {
      let next = i + 1;
      while (next < text.length && /\s/.test(text[next] ?? "")) next += 1;
      const following = text[next];
      if (following === "}" || following === "]") {
        changed = true;
        continue;
      }
    }
    out += char;
  }
  return { text: out, changed };
}

const CONTROL_ESCAPES: Readonly<Record<string, string>> = {
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
};

/** Escape raw control characters inside string literals (invalid JSON). */
export function escapeControlChars(text: string): SalvageTransform {
  let out = "";
  let inString = false;
  let escaped = false;
  let changed = false;
  for (const char of text) {
    if (!inString) {
      out += char;
      if (char === '"') inString = true;
      continue;
    }
    if (escaped) {
      out += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      out += char;
      escaped = true;
      continue;
    }
    if (char === '"') {
      out += char;
      inString = false;
      continue;
    }
    const replacement = CONTROL_ESCAPES[char];
    if (replacement !== undefined) {
      out += replacement;
      changed = true;
      continue;
    }
    if (char < " ") {
      out += `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;
      changed = true;
      continue;
    }
    out += char;
  }
  return { text: out, changed };
}
