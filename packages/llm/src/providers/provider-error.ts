import {
  isRecord,
  numberField,
  parseJson,
  recordField,
  stringField,
  type JsonRecord,
} from "./json.js";

/**
 * Provider error text extraction. Aggregators (OpenRouter) wrap the real
 * upstream failure as a generic top message ("Provider returned error")
 * and hide the actionable detail in error.metadata.raw / provider_name;
 * dropping that left users with an undebuggable 400 (2026-12-19). Every
 * fragment collected here passes through sanitize() before it can reach
 * an LlmError, the UI, or logs.
 */

/** Cap for one composed provider error detail; generous enough for a
 * nested upstream message, small enough for a chat error banner. */
const MAX_ERROR_CHARS = 600;

/** Scrub anything key-shaped from provider text before it reaches an error.
 * Redaction runs before truncation so a cut can never expose a key prefix. */
export function sanitize(text: string, apiKey: string | null): string {
  let clean = text;
  if (apiKey !== null && apiKey !== "") clean = clean.replaceAll(apiKey, "[redacted]");
  clean = clean.replace(/Bearer\s+\S+/gi, "Bearer [redacted]");
  clean = clean.replace(/(x-api-key["':\s]+)\S+/gi, "$1[redacted]");
  return clean.slice(0, MAX_ERROR_CHARS);
}

function scalarField(record: JsonRecord, key: string): string | null {
  const text = stringField(record, key);
  if (text !== null && text !== "") return text;
  const number = numberField(record, key);
  return number === null ? null : String(number);
}

/** code/type/status/param tags (OpenAI, Gemini and Anthropic spellings). */
function detailTags(error: JsonRecord): string | null {
  const tags: string[] = [];
  for (const key of ["code", "type", "status", "param"]) {
    const value = scalarField(error, key);
    if (value !== null) tags.push(`${key}: ${value}`);
  }
  return tags.length === 0 ? null : `(${tags.join(", ")})`;
}

/** message on the record itself or one error-nesting level down. */
function nestedMessage(record: JsonRecord): string | null {
  const direct = stringField(record, "message");
  if (direct !== null && direct !== "") return direct;
  const inner = recordField(record, "error");
  return inner === null ? null : nestedMessage(inner);
}

/** OpenRouter metadata.raw: a JSON string (usually), a record, or prose. */
function rawDetail(raw: unknown): string | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") return null;
    const parsed = parseJson(trimmed);
    if (isRecord(parsed)) return nestedMessage(parsed) ?? trimmed;
    return trimmed;
  }
  if (isRecord(raw)) return nestedMessage(raw) ?? JSON.stringify(raw);
  return null;
}

/** metadata: upstream provider name plus raw detail; anything else in the
 * record is still shown compactly rather than silently dropped. */
function metadataDetail(metadata: JsonRecord): string | null {
  const providerName = stringField(metadata, "provider_name");
  const detail = rawDetail(metadata["raw"]);
  const parts: string[] = [];
  if (providerName !== null && providerName !== "") parts.push(`via ${providerName}`);
  if (detail !== null) parts.push(detail);
  if (parts.length > 0) return parts.join(": ");
  const compact = JSON.stringify(metadata);
  return compact === "{}" ? null : compact;
}

function errorParts(parsed: JsonRecord): string[] {
  const error = recordField(parsed, "error");
  const message =
    error === null
      ? (stringField(parsed, "message") ?? stringField(parsed, "error"))
      : stringField(error, "message");
  const parts: string[] = [];
  if (message !== null && message !== "") parts.push(message);
  if (error !== null) {
    const tags = detailTags(error);
    if (tags !== null) parts.push(tags);
  }
  const metadata =
    (error === null ? null : recordField(error, "metadata")) ?? recordField(parsed, "metadata");
  if (metadata !== null) {
    const detail = metadataDetail(metadata);
    const duplicate =
      detail !== null && message !== null && (detail === message || message.includes(detail));
    if (detail !== null && !duplicate) parts.push(detail);
  }
  return parts;
}

/** Most detailed sanitized message a provider error body offers. */
export function providerErrorMessage(bodyText: string, apiKey: string | null): string {
  const parsed = parseJson(bodyText);
  if (isRecord(parsed)) {
    const parts = errorParts(parsed);
    if (parts.length > 0) return sanitize(parts.join(" — "), apiKey);
  }
  const trimmed = bodyText.trim();
  return trimmed === "" ? "no error detail from provider" : sanitize(trimmed, apiKey);
}
