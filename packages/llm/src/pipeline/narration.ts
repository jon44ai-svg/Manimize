import { PIPELINE_CONFIG } from "./config.js";
import { AUTO_FIX_KINDS, issue, type AutoFix, type ValidationIssue } from "./envelope.js";

/**
 * Narration script validation, shared by artifact text blocks and
 * add-text/edit-text ops. Absent/null/blank means no narration (blank
 * is dropped as an auto-fix, not an error); over-cap is an issue so
 * the repair turn shortens it instead of speech being cut silently.
 */
export function narrationIssue(value: unknown, path: string): ValidationIssue | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    return issue("artifact", path, "narration must be a string when present");
  }
  return value.length > PIPELINE_CONFIG.maxNarrationChars
    ? issue(
        "artifact",
        path,
        `narration over the cap of ${PIPELINE_CONFIG.maxNarrationChars} chars; shorten the spoken script`,
      )
    : null;
}

/** Parsed narration (null = none); pushes an issue/auto-fix as needed. */
export function parseNarration(
  value: unknown,
  path: string,
  issues: ValidationIssue[],
  autoFixes: AutoFix[],
): string | null {
  const problem = narrationIssue(value, path);
  if (problem !== null) {
    issues.push(problem);
    return null;
  }
  if (typeof value !== "string") return null;
  if (value.trim().length === 0) {
    autoFixes.push({
      kind: AUTO_FIX_KINDS.tokenFixed,
      path,
      message: "dropped empty narration",
    });
    return null;
  }
  return value;
}
