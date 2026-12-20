import { parseScene } from "@manimize/ir";
import type {
  Artifact,
  ArtifactBlock,
  ArtifactFileParseResult,
  ArtifactPreview,
  SaveArtifactFileResult,
} from "./artifactTypes";

/**
 * TEMPORARY local .manimize.json implementation (wave3 stream D) so
 * export/import round-trips before stream C's artifact core lands.
 * Integrator: delete this file and delegate the adapter's file methods
 * to stream C's serialize/parse/preview + stream A's platform save port.
 */

export const ARTIFACT_FILE_EXTENSION = ".manimize.json";
const ARTIFACT_FILE_FORMAT = "manimize-artifact";
const ARTIFACT_FILE_VERSION = 1;

export function previewArtifactLocal(artifact: Artifact): ArtifactPreview {
  const diagramCount = artifact.blocks.filter((block) => block.kind === "diagram").length;
  return {
    title: artifact.title,
    diagramCount,
    textBlockCount: artifact.blocks.length - diagramCount,
    blockCount: artifact.blocks.length,
  };
}

function artifactFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug.length > 0 ? slug : "artifact"}${ARTIFACT_FILE_EXTENSION}`;
}

export function serializeArtifactFileLocal(artifact: Artifact): {
  filename: string;
  contents: string;
} {
  const envelope = {
    format: ARTIFACT_FILE_FORMAT,
    version: ARTIFACT_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    artifact,
  };
  return {
    filename: artifactFilename(artifact.title),
    contents: JSON.stringify(envelope, null, 2),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" ? value : null;
}

function parseBlock(raw: unknown, newBlockId: () => string): ArtifactBlock | null {
  if (!isRecord(raw)) return null;
  const id = stringField(raw, "id") ?? newBlockId();
  if (raw["kind"] === "text") {
    const markdown = stringField(raw, "markdown");
    return markdown === null ? null : { kind: "text", id, markdown };
  }
  if (raw["kind"] === "diagram") {
    try {
      const scene = parseScene(raw["scene"]);
      return { kind: "diagram", id, title: stringField(raw, "title") ?? scene.title, scene };
    } catch {
      return null;
    }
  }
  return null;
}

export function parseArtifactFileLocal(
  text: string,
  newBlockId: () => string,
): ArtifactFileParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not valid JSON, so it cannot be an artifact file." };
  }
  const candidate = isRecord(parsed) && isRecord(parsed["artifact"]) ? parsed["artifact"] : parsed;
  if (!isRecord(candidate) || !Array.isArray(candidate["blocks"])) {
    return {
      ok: false,
      error: "That JSON has no artifact blocks — expected a .manimize.json file.",
    };
  }
  const blocks: ArtifactBlock[] = [];
  for (const rawBlock of candidate["blocks"]) {
    const block = parseBlock(rawBlock, newBlockId);
    if (block === null) {
      return { ok: false, error: "One block in that file is not a valid text or diagram block." };
    }
    blocks.push(block);
  }
  const now = new Date().toISOString();
  const artifact: Artifact = {
    id: stringField(candidate, "id") ?? newBlockId(),
    title: stringField(candidate, "title") ?? "Imported artifact",
    prompt: stringField(candidate, "prompt") ?? "",
    blocks,
    createdAt: stringField(candidate, "createdAt") ?? now,
    updatedAt: stringField(candidate, "updatedAt") ?? now,
  };
  return { ok: true, artifact, preview: previewArtifactLocal(artifact) };
}

/** Download-anchor save for now; stream A's platform port replaces this. */
export async function saveArtifactFileLocal(artifact: Artifact): Promise<SaveArtifactFileResult> {
  const { filename, contents } = serializeArtifactFileLocal(artifact);
  try {
    const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    return { ok: true, filename };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Download failed." };
  }
}
