import { ARTIFACT_SCHEMA_VERSION, validateArtifact } from "./artifact.js";
import {
  ARTIFACT_FILE_FORMAT,
  ARTIFACT_FILE_LIMITS,
  artifactPreview,
  type ArtifactFileFailure,
  type ArtifactFileParseResult,
} from "./artifact-file.js";
import { hashArtifact } from "./artifact-helpers.js";
import {
  FILE_KEYS,
  forbiddenKeyPath,
  isRecord,
  pickKnown,
  stripUnknownFields,
} from "./artifact-file-guard.js";

/** Hostile-import parsing for artifact files (see artifact-file.ts). */

function failure(reason: ArtifactFileFailure, message: string): ArtifactFileParseResult {
  return { ok: false, reason, message };
}

/** Parse + validate artifact file text. Never throws. */
export async function parseArtifactFile(text: string): Promise<ArtifactFileParseResult> {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > ARTIFACT_FILE_LIMITS.maxBytes) {
    return failure(
      "too-large",
      `file is ${bytes} bytes, over the cap of ${ARTIFACT_FILE_LIMITS.maxBytes}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return failure("invalid-json", "file is not valid JSON");
  }
  if (!isRecord(parsed)) return failure("bad-format", "file must contain a JSON object");
  const forbidden = forbiddenKeyPath(parsed, "$", 0);
  if (forbidden === "too-deep") return failure("invalid-artifact", "file is nested too deeply");
  if (forbidden !== null) {
    return failure("forbidden-field", `file contains a forbidden secret field at ${forbidden}`);
  }
  const warnings: string[] = [];
  const dropped: string[] = [];
  let artifactValue: unknown;
  let declaredHash: unknown = null;
  if (parsed["format"] === undefined && Array.isArray(parsed["blocks"])) {
    warnings.push("bare artifact JSON without the manimize-artifact file envelope");
    artifactValue = parsed;
  } else {
    if (parsed["format"] !== ARTIFACT_FILE_FORMAT) {
      return failure("bad-format", `format must be "${ARTIFACT_FILE_FORMAT}"`);
    }
    if (parsed["schemaVersion"] !== ARTIFACT_SCHEMA_VERSION) {
      const version = JSON.stringify(parsed["schemaVersion"]);
      return failure(
        "unsupported-version",
        `schemaVersion ${version} is not supported (expected ${ARTIFACT_SCHEMA_VERSION})`,
      );
    }
    pickKnown(parsed, FILE_KEYS, "$", dropped);
    artifactValue = parsed["artifact"];
    declaredHash = parsed["contentHash"];
  }
  if (!isRecord(artifactValue)) {
    return failure("invalid-artifact", "file does not contain an artifact object");
  }
  const checked = validateArtifact(stripUnknownFields(artifactValue, dropped));
  if (!checked.ok) {
    const detail = checked.issues.map((entry) => `${entry.path}: ${entry.message}`).join("; ");
    return failure("invalid-artifact", `invalid artifact: ${detail}`);
  }
  if (dropped.length > 0) {
    warnings.push(`dropped unknown fields: ${dropped.slice(0, 8).join(", ")}`);
  }
  if (typeof declaredHash !== "string") {
    warnings.push("no content hash in file; imported without integrity check");
  } else if (declaredHash !== (await hashArtifact(checked.artifact))) {
    warnings.push("content hash mismatch (file may have been hand-edited); imported anyway");
  }
  return {
    ok: true,
    artifact: checked.artifact,
    preview: artifactPreview(checked.artifact),
    warnings,
  };
}
