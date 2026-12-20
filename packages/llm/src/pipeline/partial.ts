import type { Scene } from "@manimize/ir";
import type { ValidateOptions } from "./envelope.js";
import { closeTruncatedJson } from "./truncated-json.js";
import { validateEnvelope, validateRawOutput } from "./validate-output.js";

export { closeTruncatedJson } from "./truncated-json.js";

/**
 * Streaming partial render: try to recover a valid scene from incomplete
 * streamed JSON. Only a scene that passes full validation is ever returned,
 * so the stage never renders garbage mid-stream.
 */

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
