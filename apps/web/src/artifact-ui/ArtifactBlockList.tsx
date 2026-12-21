import type { Artifact, ArtifactBlock } from "./artifactAdapter";
import { ArtifactBlockCard } from "./ArtifactBlockCard";
import type { ArtifactStatus } from "./ArtifactStatusLine";
import { moveBlock, removeBlock, replaceBlock } from "./artifactBlocks";

/** Ordered block cards with move/remove/change wiring. */
export function ArtifactBlockList(props: {
  readonly artifact: Artifact;
  onArtifactChange(artifact: Artifact): void;
  onStatus(status: ArtifactStatus): void;
}) {
  const { artifact } = props;
  if (artifact.blocks.length === 0) {
    return (
      <p className="artifact-status artifact-status-info">
        This artifact has no blocks yet — add a text block or a diagram.
      </p>
    );
  }
  return (
    <>
      {artifact.blocks.map((block, index) => (
        <ArtifactBlockCard
          key={block.id}
          block={block}
          narrationArtifact={artifact}
          index={index}
          total={artifact.blocks.length}
          onMove={(direction) => props.onArtifactChange(moveBlock(artifact, block.id, direction))}
          onRemove={() => {
            props.onArtifactChange(removeBlock(artifact, block.id));
            props.onStatus({ kind: "info", message: "Block removed." });
          }}
          onChange={(next) => props.onArtifactChange(replaceBlock(artifact, next))}
        />
      ))}
    </>
  );
}

/** Horizontal diagram jump strip; scrolls the block into view. */
export function ArtifactJumpNav(props: { readonly diagrams: readonly ArtifactBlock[] }) {
  return (
    <nav className="artifact-jump-nav" data-testid="artifact-jump-nav" aria-label="Diagrams">
      {props.diagrams.map((block) => (
        <button
          key={block.id}
          type="button"
          data-testid={`artifact-jump-${block.id}`}
          onClick={() =>
            document
              .getElementById(`artifact-block-${block.id}`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        >
          {block.kind === "diagram" ? block.title : block.id}
        </button>
      ))}
    </nav>
  );
}

/** Add-text / add-diagram row under the block list. */
export function ArtifactAddRow(props: { onAddText(): void; onAddDiagram(): void }) {
  return (
    <div className="artifact-add-row">
      <button type="button" data-testid="artifact-add-text" onClick={props.onAddText}>
        Add text block
      </button>
      <button type="button" data-testid="artifact-add-diagram" onClick={props.onAddDiagram}>
        Add diagram
      </button>
    </div>
  );
}
