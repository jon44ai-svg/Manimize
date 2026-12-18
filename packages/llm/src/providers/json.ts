/** Narrowing helpers for untrusted provider JSON. No casts: every field is
 * checked before use, absence becomes null (never undefined soup). */

export type JsonRecord = Readonly<Record<string, unknown>>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function recordField(record: JsonRecord, key: string): JsonRecord | null {
  const value = record[key];
  return isRecord(value) ? value : null;
}

export function stringField(record: JsonRecord, key: string): string | null {
  const value = record[key];
  return typeof value === "string" ? value : null;
}

export function numberField(record: JsonRecord, key: string): number | null {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function arrayField(record: JsonRecord, key: string): readonly unknown[] {
  const value = record[key];
  return Array.isArray(value) ? value : [];
}

export function firstRecord(items: readonly unknown[]): JsonRecord | null {
  for (const item of items) {
    if (isRecord(item)) return item;
  }
  return null;
}

/** Parse JSON text; null on any syntax error (callers decide the LlmError). */
export function parseJson(text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return null;
  }
}

/** Text from a string-or-content-parts field (chat message content shapes). */
export function textFromContent(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  let text = "";
  for (const part of value) {
    if (isRecord(part)) text += stringField(part, "text") ?? "";
  }
  return text;
}
