import type { ArtifactBlock } from "./artifactAdapter";
import { ArtifactDiagramBlock } from "./ArtifactDiagramBlock";
import { ArtifactTextBlock } from "./ArtifactTextBlock";
import type { BlockMoveDirection } from "./artifactBlocks";
import type { NarrationArtifactInput } from "./narrationScript";

export interface ArtifactBlockCardProps {
  readonly block: ArtifactBlock;
  readonly narrationArtifact?: NarrationArtifactInput | null;
  readonly index: number;
  readonly total: number;
  onMove(direction: BlockMoveDirection): void;
  onRemove(): void;
  onChange(block: ArtifactBlock): void;
}

/**
 * One artifact block with up/down/remove controls (no drag, per Jo's
 * no-nonsense UI rule). Bodies live in ArtifactTextBlock /
 * ArtifactDiagramBlock.
 */
export function ArtifactBlockCard(props: ArtifactBlockCardProps) {
  const { block } = props;
  const label = block.kind === "diagram" ? `Diagram · ${block.title}` : "Text";
  return (
    <article
      className="artifact-block"
      id={`artifact-block-${block.id}`}
      data-testid={`artifact-block-${block.id}`}
      data-artifact-block={block.id}
      data-kind={block.kind}
      aria-label={label}
    >
      <div className="artifact-block-head">
        <span className="artifact-block-label">{label}</span>
        <div className="artifact-block-actions">
          <button
            type="button"
            data-testid={`artifact-block-up-${block.id}`}
            aria-label={`Move ${label} up`}
            disabled={props.index === 0}
            onClick={() => props.onMove("up")}
          >
            ↑
          </button>
          <button
            type="button"
            data-testid={`artifact-block-down-${block.id}`}
            aria-label={`Move ${label} down`}
            disabled={props.index === props.total - 1}
            onClick={() => props.onMove("down")}
          >
            ↓
          </button>
          <button
            type="button"
            data-testid={`artifact-block-remove-${block.id}`}
            aria-label={`Remove ${label}`}
            onClick={props.onRemove}
          >
            ✕
          </button>
        </div>
      </div>
      {block.kind === "text" ? (
        <ArtifactTextBlock block={block} onChange={props.onChange} />
      ) : (
        <ArtifactDiagramBlock
          block={block}
          narrationArtifact={props.narrationArtifact ?? null}
          onChange={props.onChange}
        />
      )}
    </article>
  );
}
