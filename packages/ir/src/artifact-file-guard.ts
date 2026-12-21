import { ARTIFACT_FILE_LIMITS, ARTIFACT_FORBIDDEN_KEYS } from "./artifact-file.js";

/** Secret-field scan + unknown-field stripping for artifact import. */

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** First forbidden key path in the value, "too-deep", or null when clean. */
export function forbiddenKeyPath(value: unknown, path: string, depth: number): string | null {
  if (depth > ARTIFACT_FILE_LIMITS.maxNestingDepth) return "too-deep";
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const found = forbiddenKeyPath(value[index], `${path}[${index}]`, depth + 1);
      if (found !== null) return found;
    }
    return null;
  }
  if (!isRecord(value)) return null;
  for (const [key, nested] of Object.entries(value)) {
    const normalized = key.toLowerCase().replace(/[-_]/g, "");
    if (ARTIFACT_FORBIDDEN_KEYS.includes(normalized)) return `${path}.${key}`;
    const found = forbiddenKeyPath(nested, `${path}.${key}`, depth + 1);
    if (found !== null) return found;
  }
  return null;
}

const keysOf = (list: string): readonly string[] => list.split(",");
export const FILE_KEYS = keysOf("format,schemaVersion,exportedAt,contentHash,artifact");
const ARTIFACT_KEYS = keysOf("schemaVersion,id,title,artifactPrompt,blocks,metadata");
const DIAGRAM_KEYS = keysOf("kind,id,title,scene");
const TEXT_KEYS = keysOf("kind,id,markdown,narration");
const SCENE_KEYS = keysOf("version,id,title,seed,fps,size,background,parameters,timeline,nodes");
const METADATA_KEYS = keysOf("createdAt,updatedAt");

/** Copy only known keys, recording dropped paths for the import warning. */
export function pickKnown(
  record: JsonRecord,
  keys: readonly string[],
  path: string,
  dropped: string[],
): JsonRecord {
  const picked: JsonRecord = {};
  for (const [key, value] of Object.entries(record)) {
    if (keys.includes(key)) picked[key] = value;
    else dropped.push(`${path}.${key}`);
  }
  return picked;
}

export function stripUnknownFields(artifact: JsonRecord, dropped: string[]): JsonRecord {
  const stripped = pickKnown(artifact, ARTIFACT_KEYS, "artifact", dropped);
  if (Array.isArray(stripped["blocks"])) {
    stripped["blocks"] = stripped["blocks"].map((block: unknown, index: number) => {
      if (!isRecord(block)) return block;
      const keys = block["kind"] === "text" ? TEXT_KEYS : DIAGRAM_KEYS;
      const picked = pickKnown(block, keys, `artifact.blocks[${index}]`, dropped);
      if (isRecord(picked["scene"])) {
        picked["scene"] = pickKnown(
          picked["scene"],
          SCENE_KEYS,
          `artifact.blocks[${index}].scene`,
          dropped,
        );
      }
      return picked;
    });
  }
  if (isRecord(stripped["metadata"])) {
    stripped["metadata"] = pickKnown(
      stripped["metadata"],
      METADATA_KEYS,
      "artifact.metadata",
      dropped,
    );
  }
  return stripped;
}
