import type { Scene } from "@manimize/ir";
import type { Artifact, ArtifactBlock } from "./artifactAdapter";

/**
 * Pure artifact edit transitions for the UI. Untouched blocks keep their
 * object identity so mounted diagram stages do not reset on edits
 * elsewhere. Timestamps are left alone: persistence (stream C) owns
 * updatedAt when it saves conversation.artifact.
 */

export type BlockMoveDirection = "up" | "down";

export function moveBlock(
  artifact: Artifact,
  blockId: string,
  direction: BlockMoveDirection,
): Artifact {
  const index = artifact.blocks.findIndex((block) => block.id === blockId);
  const target = direction === "up" ? index - 1 : index + 1;
  const moving = artifact.blocks[index];
  const displaced = artifact.blocks[target];
  if (moving === undefined || displaced === undefined) return artifact;
  const blocks = artifact.blocks.map((block, at) =>
    at === index ? displaced : at === target ? moving : block,
  );
  return { ...artifact, blocks };
}

export function removeBlock(artifact: Artifact, blockId: string): Artifact {
  if (!artifact.blocks.some((block) => block.id === blockId)) return artifact;
  return { ...artifact, blocks: artifact.blocks.filter((block) => block.id !== blockId) };
}

export function replaceBlock(artifact: Artifact, next: ArtifactBlock): Artifact {
  return {
    ...artifact,
    blocks: artifact.blocks.map((block) => (block.id === next.id ? next : block)),
  };
}

export function appendTextBlock(artifact: Artifact, blockId: string): Artifact {
  const block: ArtifactBlock = {
    kind: "text",
    id: blockId,
    markdown: "New text block — tap Edit to write markdown and $\\TeX$.",
  };
  return { ...artifact, blocks: [...artifact.blocks, block] };
}

export function appendDiagramBlock(artifact: Artifact, blockId: string, scene: Scene): Artifact {
  const block: ArtifactBlock = { kind: "diagram", id: blockId, title: scene.title, scene };
  return { ...artifact, blocks: [...artifact.blocks, block] };
}

export function withArtifactTitle(artifact: Artifact, title: string): Artifact {
  return { ...artifact, title };
}

export function withArtifactPrompt(artifact: Artifact, prompt: string): Artifact {
  return { ...artifact, prompt };
}

/** Rename a diagram block and its scene title together (stage heading). */
export function renameDiagramBlock(block: ArtifactBlock, title: string): ArtifactBlock {
  if (block.kind !== "diagram") return block;
  return { ...block, title, scene: { ...block.scene, title } };
}

export function diagramBlocks(artifact: Artifact): readonly ArtifactBlock[] {
  return artifact.blocks.filter((block) => block.kind === "diagram");
}
