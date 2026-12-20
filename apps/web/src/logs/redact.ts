import { REDACTED } from "./config";

/**
 * Secret scrubbing for every string that enters the log store, an export,
 * or an imported-log view. Provider errors routinely echo request headers
 * and URLs, so redaction runs at append time (not just export time) and
 * again on import — a key can never persist in the ring buffer.
 */

const SECRET_PATTERNS: readonly { readonly pattern: RegExp; readonly replacement: string }[] = [
  // OpenAI / Anthropic / OpenRouter style keys (sk-…, sk-ant-…, sk-or-v1-…).
  { pattern: /\bsk-[A-Za-z0-9_-]{8,}\b/g, replacement: REDACTED },
  // Authorization headers, with or without the header name.
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, replacement: `Bearer ${REDACTED}` },
  // key: value / key=value pairs for the usual credential field names.
  {
    pattern:
      /\b(api[-_ ]?key|x-api-key|authorization|access[-_ ]?token|refresh[-_ ]?token|client[-_ ]?secret|secret|password)\b(\s*[:=]\s*)["']?(?!(?:Bearer|\[redacted\])\b)[^\s"',}&[\]]+/gi,
    replacement: `$1$2${REDACTED}`,
  },
  // Credential query parameters in echoed URLs (?key=…, &api_key=…).
  {
    pattern: /([?&](?:key|api_key|apikey|token|access_token)=)[^&\s"'[\]]+/gi,
    replacement: `$1${REDACTED}`,
  },
  // GitHub, Google, Slack token shapes.
  { pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, replacement: REDACTED },
  { pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, replacement: REDACTED },
  { pattern: /\bAIza[A-Za-z0-9_-]{20,}\b/g, replacement: REDACTED },
  { pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, replacement: REDACTED },
  // JWTs (three base64url segments, header always starts eyJ).
  {
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replacement: REDACTED,
  },
];

/** Scrub every known secret pattern from one string. */
export function redactSecrets(text: string): string {
  let out = text;
  for (const { pattern, replacement } of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * True when the text still contains a recognizable secret. Used by the
 * secret-scan test over serialized exports; patterns are re-created so
 * lastIndex state from the global regexes cannot leak between calls.
 */
export function containsSecret(text: string): boolean {
  return SECRET_PATTERNS.some(({ pattern }) =>
    new RegExp(pattern.source, pattern.flags).test(text),
  );
}
