import type { Artifact as CoreArtifact } from "@manimize/ir";
import type { Artifact } from "./artifactTypes";

/** Core <-> UI artifact shape conversion (see artifactAdapter.ts). */

/** Core artifact -> UI shape (prompt/metadata flattened, titles filled). */
export function toUiArtifact(core: CoreArtifact): Artifact {
  return {
    id: core.id,
    title: core.title,
    prompt: core.artifactPrompt,
    createdAt: core.metadata.createdAt,
    updatedAt: core.metadata.updatedAt,
    blocks: core.blocks.map((block) =>
      block.kind === "text"
        ? {
            kind: "text" as const,
            id: block.id,
            markdown: block.markdown,
            ...(block.narration === undefined ? {} : { narration: block.narration }),
          }
        : {
            kind: "diagram" as const,
            id: block.id,
            title: block.title ?? block.scene.title,
            scene: block.scene,
          },
    ),
  };
}

/** UI artifact -> core shape for persistence/file export. */
export function fromUiArtifact(ui: Artifact): CoreArtifact {
  return {
    schemaVersion: 1,
    id: ui.id,
    title: ui.title.trim().length > 0 ? ui.title : "Untitled artifact",
    artifactPrompt: ui.prompt,
    metadata: { createdAt: ui.createdAt, updatedAt: new Date().toISOString() },
    blocks: ui.blocks.map((block) =>
      block.kind === "text"
        ? {
            kind: "text" as const,
            id: block.id,
            markdown: block.markdown,
            ...(block.narration === undefined ? {} : { narration: block.narration }),
          }
        : { kind: "diagram" as const, id: block.id, title: block.title, scene: block.scene },
    ),
  };
}
