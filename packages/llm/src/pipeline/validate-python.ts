import { PIPELINE_CONFIG } from "./config.js";
import { issue, type ValidateResult } from "./envelope.js";

/** Python envelope shape/caps; execution lives in generate-python.ts. */

export function pythonEnvelope(raw: Record<string, unknown>): ValidateResult {
  const code = raw["code"];
  if (typeof code !== "string" || code.trim() === "") {
    return {
      ok: false,
      issues: [issue("envelope", "code", "python envelope needs non-empty code")],
      autoFixes: [],
    };
  }
  if (code.length > PIPELINE_CONFIG.maxPythonCodeChars) {
    return {
      ok: false,
      issues: [
        issue(
          "cap",
          "code",
          `code length ${code.length} over cap ${PIPELINE_CONFIG.maxPythonCodeChars}`,
        ),
      ],
      autoFixes: [],
    };
  }
  const note = raw["note"];
  if (note !== undefined && typeof note !== "string") {
    return {
      ok: false,
      issues: [issue("envelope", "note", "note must be a string when present")],
      autoFixes: [],
    };
  }
  return {
    ok: true,
    envelope: { kind: "python", code, note: typeof note === "string" ? note : null },
    autoFixes: [],
  };
}
