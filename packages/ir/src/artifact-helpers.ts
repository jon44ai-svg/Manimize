import { hashStableValue, stableStringify } from "./hash.js";
import {
  ARTIFACT_LIMITS,
  ARTIFACT_SCHEMA_VERSION,
  type Artifact,
  type DiagramBlock,
} from "./artifact.js";
import type { Scene } from "./schema.js";
import type { ArtifactOpResult } from "./artifact-ops.js";

/** Construction, inspection and scene reconciliation for artifacts. */

export interface ArtifactFromSceneOptions {
  /** ISO timestamp used for createdAt/updatedAt (injected; no clock here). */
  readonly at: string;
  readonly id?: string;
  readonly artifactPrompt?: string;
}

/** Migrate a single scene to a one-diagram artifact. */
export function artifactFromScene(scene: Scene, options: ArtifactFromSceneOptions): Artifact {
  return {
    schemaVersion: ARTIFACT_SCHEMA_VERSION,
    id: options.id ?? `${scene.id}-artifact`.slice(0, 128),
    title: scene.title,
    artifactPrompt: options.artifactPrompt ?? "",
    blocks: [{ kind: "diagram", id: "diagram-1", scene }],
    metadata: { createdAt: options.at, updatedAt: options.at },
  };
}

export interface ArtifactBlockCounts {
  readonly blockCount: number;
  readonly diagramCount: number;
  readonly textCount: number;
}

export function artifactBlockCounts(artifact: Artifact): ArtifactBlockCounts {
  const diagramCount = artifact.blocks.filter((block) => block.kind === "diagram").length;
  return {
    blockCount: artifact.blocks.length,
    diagramCount,
    textCount: artifact.blocks.length - diagramCount,
  };
}

export function firstDiagramBlock(artifact: Artifact): DiagramBlock | null {
  return artifact.blocks.find((block): block is DiagramBlock => block.kind === "diagram") ?? null;
}

export function firstDiagramScene(artifact: Artifact): Scene | null {
  return firstDiagramBlock(artifact)?.scene ?? null;
}

/**
 * SHA-256 over the artifact's content (id, title, prompt, blocks).
 * Metadata timestamps are excluded so re-exporting unchanged content
 * keeps the same hash. Integrity hint only — not a signature.
 */
export async function hashArtifact(artifact: Artifact): Promise<string> {
  const { metadata: _metadata, ...content } = artifact;
  return hashStableValue(content);
}

function unusedDiagramBlockId(artifact: Artifact): string {
  const taken = new Set(artifact.blocks.map((block) => block.id));
  let suffix = 1;
  while (taken.has(`diagram-${suffix}`)) suffix += 1;
  return `diagram-${suffix}`;
}

/**
 * Reconcile an artifact with the conversation's current scene: the first
 * diagram block tracks scene edits (patch/slider/undo). Returns the same
 * artifact reference when nothing changed, so autosave does not churn.
 */
export function artifactWithScene(artifact: Artifact | null, scene: Scene, at: string): Artifact {
  if (artifact === null) return artifactFromScene(scene, { at });
  const first = firstDiagramBlock(artifact);
  if (first !== null && stableStringify(first.scene) === stableStringify(scene)) return artifact;
  const blocks =
    first === null
      ? [
          { kind: "diagram" as const, id: unusedDiagramBlockId(artifact), scene },
          ...artifact.blocks,
        ]
      : artifact.blocks.map((block) =>
          block.id === first.id && block.kind === "diagram" ? { ...block, scene } : block,
        );
  return { ...artifact, blocks, metadata: { ...artifact.metadata, updatedAt: at } };
}

export function withArtifactPrompt(
  artifact: Artifact,
  artifactPrompt: string,
  at: string,
): ArtifactOpResult {
  if (artifactPrompt.length > ARTIFACT_LIMITS.maxArtifactPromptChars) {
    const cap = ARTIFACT_LIMITS.maxArtifactPromptChars;
    const message = `artifact prompt is ${artifactPrompt.length} chars, over the cap of ${cap}`;
    return { ok: false, reason: "prompt-too-large", message };
  }
  return {
    ok: true,
    artifact: {
      ...artifact,
      artifactPrompt,
      metadata: { ...artifact.metadata, updatedAt: at },
    },
  };
}

export function withArtifactTitle(artifact: Artifact, title: string, at: string): ArtifactOpResult {
  if (title.trim().length === 0 || title.length > ARTIFACT_LIMITS.maxTitleChars) {
    const message = `title must be 1..${ARTIFACT_LIMITS.maxTitleChars} chars`;
    return { ok: false, reason: "title-invalid", message };
  }
  return {
    ok: true,
    artifact: { ...artifact, title, metadata: { ...artifact.metadata, updatedAt: at } },
  };
}
