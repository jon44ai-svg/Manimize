import { ARTIFACT_SCHEMA_VERSION, validateArtifact, type Artifact } from "./artifact.js";
import { artifactBlockCounts, hashArtifact } from "./artifact-helpers.js";

/**
 * Artifact file format: `<name>.manimize.json`, plain JSON (diffable,
 * hand-editable, no compression) wrapping the artifact with format,
 * schema version, export time and content hash. Import treats the file
 * as hostile: byte cap, forbidden secret-field scan, unknown fields
 * dropped with a warning, full artifact validation. A content-hash
 * mismatch warns but still imports — the hash is an integrity hint for
 * accidental corruption, not a signature, and hand-edited files are a
 * supported workflow (docs/ARTIFACT.md).
 */

export const ARTIFACT_FILE_FORMAT = "manimize-artifact" as const;
export const ARTIFACT_FILE_EXTENSION = ".manimize.json" as const;
export const ARTIFACT_FILE_LIMITS = {
  /** Hard cap on imported file size, UTF-8 bytes. */
  maxBytes: 4_000_000,
  maxNestingDepth: 64,
} as const;

/**
 * Object keys that must never appear in an artifact file, at any depth
 * (compared case-insensitively, ignoring `-`/`_`). Mirrors the share-link
 * list in apps/web/src/share/config.ts; ir cannot import web, so the
 * lists are kept in sync by docs/ARTIFACT.md.
 */
export const ARTIFACT_FORBIDDEN_KEYS: readonly string[] = [
  "apikey",
  "authorization",
  "xapikey",
  "password",
  "secret",
  "clientsecret",
  "token",
  "accesstoken",
  "refreshtoken",
  "privatekey",
];

export interface ArtifactPreview {
  readonly id: string;
  readonly title: string;
  readonly blockCount: number;
  readonly diagramCount: number;
  readonly textCount: number;
  readonly hasArtifactPrompt: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function artifactPreview(artifact: Artifact): ArtifactPreview {
  return {
    id: artifact.id,
    title: artifact.title,
    ...artifactBlockCounts(artifact),
    hasArtifactPrompt: artifact.artifactPrompt.trim().length > 0,
    createdAt: artifact.metadata.createdAt,
    updatedAt: artifact.metadata.updatedAt,
  };
}

export function artifactFileName(artifact: Artifact): string {
  const slug = artifact.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${slug.length > 0 ? slug : artifact.id}${ARTIFACT_FILE_EXTENSION}`;
}

/**
 * Serialize to file text. The artifact is normalized through validation
 * first, so re-serializing a parsed file with the same exportedAt is
 * byte-stable. Throws when the artifact is invalid.
 */
export async function serializeArtifactFile(
  artifact: Artifact,
  exportedAt: string,
): Promise<string> {
  const checked = validateArtifact(artifact);
  if (!checked.ok) {
    const detail = checked.issues.map((entry) => `${entry.path}: ${entry.message}`).join("; ");
    throw new Error(`Cannot export invalid artifact: ${detail}`);
  }
  const file = {
    format: ARTIFACT_FILE_FORMAT,
    schemaVersion: ARTIFACT_SCHEMA_VERSION,
    exportedAt,
    contentHash: await hashArtifact(checked.artifact),
    artifact: checked.artifact,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export type ArtifactFileFailure =
  | "too-large"
  | "invalid-json"
  | "bad-format"
  | "unsupported-version"
  | "forbidden-field"
  | "invalid-artifact";

export type ArtifactFileParseResult =
  | {
      readonly ok: true;
      readonly artifact: Artifact;
      readonly preview: ArtifactPreview;
      readonly warnings: readonly string[];
    }
  | { readonly ok: false; readonly reason: ArtifactFileFailure; readonly message: string };
