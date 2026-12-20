import { ARTIFACT_LIMITS, type Artifact, type ArtifactBlock } from "./artifact.js";

/**
 * Pure block edits. Every operation returns a result instead of throwing
 * and bumps metadata.updatedAt to the injected timestamp, so callers own
 * the clock and tests stay deterministic. Inputs are never mutated.
 */

export type ArtifactOpFailure =
  | "duplicate-block-id"
  | "unknown-block"
  | "block-cap"
  | "diagram-cap"
  | "index-out-of-range"
  | "last-block"
  | "markdown-too-large"
  | "prompt-too-large"
  | "title-invalid";

export type ArtifactOpResult =
  | { readonly ok: true; readonly artifact: Artifact }
  | { readonly ok: false; readonly reason: ArtifactOpFailure; readonly message: string };

function fail(reason: ArtifactOpFailure, message: string): ArtifactOpResult {
  return { ok: false, reason, message };
}

function succeed(
  artifact: Artifact,
  blocks: readonly ArtifactBlock[],
  at: string,
): ArtifactOpResult {
  const metadata = { ...artifact.metadata, updatedAt: at };
  return { ok: true, artifact: { ...artifact, blocks: [...blocks], metadata } };
}

function blockProblem(block: ArtifactBlock): ArtifactOpResult | null {
  const cap = ARTIFACT_LIMITS.maxMarkdownChars;
  return block.kind === "text" && block.markdown.length > cap
    ? fail(
        "markdown-too-large",
        `markdown is ${block.markdown.length} chars, over the cap of ${cap}`,
      )
    : null;
}

export interface AddBlockOptions {
  readonly at: string;
  /** Insertion index; omitted appends at the end. */
  readonly index?: number;
}

export function addArtifactBlock(
  artifact: Artifact,
  block: ArtifactBlock,
  options: AddBlockOptions,
): ArtifactOpResult {
  const problem = blockProblem(block);
  if (problem !== null) return problem;
  if (artifact.blocks.some((entry) => entry.id === block.id)) {
    return fail("duplicate-block-id", `a block with id "${block.id}" already exists`);
  }
  if (artifact.blocks.length >= ARTIFACT_LIMITS.maxBlocks) {
    return fail("block-cap", `artifact already has ${ARTIFACT_LIMITS.maxBlocks} blocks`);
  }
  const diagrams = artifact.blocks.filter((entry) => entry.kind === "diagram").length;
  if (block.kind === "diagram" && diagrams >= ARTIFACT_LIMITS.maxDiagrams) {
    return fail("diagram-cap", `artifact already has ${ARTIFACT_LIMITS.maxDiagrams} diagrams`);
  }
  const index = options.index ?? artifact.blocks.length;
  if (!Number.isInteger(index) || index < 0 || index > artifact.blocks.length) {
    return fail("index-out-of-range", `index ${index} is outside 0..${artifact.blocks.length}`);
  }
  const blocks = [...artifact.blocks];
  blocks.splice(index, 0, block);
  return succeed(artifact, blocks, options.at);
}

export function removeArtifactBlock(
  artifact: Artifact,
  blockId: string,
  at: string,
): ArtifactOpResult {
  if (!artifact.blocks.some((entry) => entry.id === blockId)) {
    return fail("unknown-block", `no block with id "${blockId}"`);
  }
  if (artifact.blocks.length <= 1) {
    return fail("last-block", "an artifact keeps at least one block");
  }
  return succeed(
    artifact,
    artifact.blocks.filter((entry) => entry.id !== blockId),
    at,
  );
}

/** Move a block to a new index (its final position in the order). */
export function moveArtifactBlock(
  artifact: Artifact,
  blockId: string,
  toIndex: number,
  at: string,
): ArtifactOpResult {
  const fromIndex = artifact.blocks.findIndex((entry) => entry.id === blockId);
  if (fromIndex < 0) return fail("unknown-block", `no block with id "${blockId}"`);
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= artifact.blocks.length) {
    return fail(
      "index-out-of-range",
      `index ${toIndex} is outside 0..${artifact.blocks.length - 1}`,
    );
  }
  const blocks = [...artifact.blocks];
  const [moved] = blocks.splice(fromIndex, 1);
  if (moved === undefined) return fail("unknown-block", `no block with id "${blockId}"`);
  blocks.splice(toIndex, 0, moved);
  return succeed(artifact, blocks, at);
}

/** Replace the block with the same id (edit diagram scene/title or text). */
export function replaceArtifactBlock(
  artifact: Artifact,
  block: ArtifactBlock,
  at: string,
): ArtifactOpResult {
  const problem = blockProblem(block);
  if (problem !== null) return problem;
  if (!artifact.blocks.some((entry) => entry.id === block.id)) {
    return fail("unknown-block", `no block with id "${block.id}"`);
  }
  return succeed(
    artifact,
    artifact.blocks.map((entry) => (entry.id === block.id ? block : entry)),
    at,
  );
}

export function editTextBlock(
  artifact: Artifact,
  blockId: string,
  markdown: string,
  at: string,
): ArtifactOpResult {
  const existing = artifact.blocks.find((entry) => entry.id === blockId);
  if (existing === undefined || existing.kind !== "text") {
    return fail("unknown-block", `no text block with id "${blockId}"`);
  }
  return replaceArtifactBlock(artifact, { ...existing, markdown }, at);
}
