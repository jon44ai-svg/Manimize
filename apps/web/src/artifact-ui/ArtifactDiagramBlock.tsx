import { SceneStage } from "../chat/SceneStage";
import type { ArtifactBlock, ArtifactDiagramBlock as DiagramBlock } from "./artifactAdapter";
import { renameDiagramBlock } from "./artifactBlocks";

const noop = (): void => undefined;

/**
 * Diagram block body: rename field + SceneStage wholesale (canvas,
 * sliders, tempo/timeline, per-diagram export entry). Scene edits
 * (tempo, timeline) flow back into the artifact block.
 */
export function ArtifactDiagramBlock(props: {
  readonly block: DiagramBlock;
  onChange(block: ArtifactBlock): void;
}) {
  const { block } = props;
  return (
    <div>
      <input
        // Uncontrolled + keyed by title: commit on blur/Enter so typing a
        // rename does not recreate the scene (and reset the stage) per key.
        key={`${block.id}:${block.title}`}
        className="artifact-diagram-title"
        data-testid={`artifact-diagram-title-${block.id}`}
        aria-label="Diagram name"
        defaultValue={block.title}
        onBlur={(event) => {
          const title = event.target.value.trim();
          if (title.length > 0 && title !== block.title) {
            props.onChange(renameDiagramBlock(block, title));
          } else {
            event.target.value = block.title;
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <SceneStage
        scene={block.scene}
        previewScene={null}
        canUndo={false}
        canRedo={false}
        onUndo={noop}
        onRedo={noop}
        onSceneChange={(scene) => props.onChange({ ...block, title: scene.title, scene })}
      />
    </div>
  );
}
