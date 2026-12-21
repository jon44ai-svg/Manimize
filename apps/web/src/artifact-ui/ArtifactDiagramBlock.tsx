import { useEffect, useRef, useState } from "react";
import { SceneStage } from "../chat/SceneStage";
import type { ArtifactBlock, ArtifactDiagramBlock as DiagramBlock } from "./artifactAdapter";
import type { NarrationArtifactInput } from "./narrationScript";
import { renameDiagramBlock } from "./artifactBlocks";

const noop = (): void => undefined;
/** Mount a diagram's stage this far before it scrolls into view. */
const STAGE_MOUNT_ROOT_MARGIN = "900px";

/**
 * Diagram block body: rename field + SceneStage wholesale (canvas,
 * sliders, tempo/timeline, per-diagram export entry). Scene edits
 * (tempo, timeline) flow back into the artifact block.
 *
 * The stage mounts only near the viewport: every mounted SceneStage
 * runs its own animation-frame renderer, so an artifact with many
 * diagrams (or a hidden stage tab) must not keep them all rendering.
 * Offscreen, a placeholder holds the measured stage height so scroll
 * position does not jump. Slider values are SceneStage-local and reset
 * on remount; scene edits persist in the block.
 */
export function ArtifactDiagramBlock(props: {
  readonly block: DiagramBlock;
  readonly narrationArtifact?: NarrationArtifactInput | null;
  onChange(block: ArtifactBlock): void;
}) {
  const { block } = props;
  const stageGate = useStageGate();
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
      <div ref={stageGate.wrapRef}>
        {stageGate.nearViewport ? (
          <SceneStage
            scene={block.scene}
            narrationArtifact={props.narrationArtifact ?? null}
            previewScene={null}
            canUndo={false}
            canRedo={false}
            onUndo={noop}
            onRedo={noop}
            onSceneChange={(scene) => props.onChange({ ...block, title: scene.title, scene })}
          />
        ) : (
          <div
            className="artifact-stage-placeholder"
            data-testid={`artifact-stage-placeholder-${block.id}`}
            style={stageGate.stageHeight === null ? undefined : { height: stageGate.stageHeight }}
          >
            {block.title} — diagram loads when scrolled into view.
          </div>
        )}
      </div>
    </div>
  );
}

function useStageGate(): {
  readonly wrapRef: React.RefObject<HTMLDivElement | null>;
  readonly nearViewport: boolean;
  readonly stageHeight: number | null;
} {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [stageHeight, setStageHeight] = useState<number | null>(null);

  useEffect(() => {
    const element = wrapRef.current;
    if (element === null || typeof IntersectionObserver === "undefined") {
      setNearViewport(true);
      return;
    }
    // Root must be the scrollable ancestor: rootMargin cannot expand
    // past an intermediate clip container, so a viewport root never
    // mounts diagrams just below the stage slot's fold.
    let root: Element | null = element.parentElement;
    while (root !== null) {
      const overflowY = getComputedStyle(root).overflowY;
      if (overflowY === "auto" || overflowY === "scroll") break;
      root = root.parentElement;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry === undefined) return;
        if (entry.isIntersecting) {
          setNearViewport(true);
        } else {
          if (wrapRef.current !== null && wrapRef.current.offsetHeight > 0) {
            setStageHeight(wrapRef.current.offsetHeight);
          }
          setNearViewport(false);
        }
      },
      { root, rootMargin: STAGE_MOUNT_ROOT_MARGIN },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { wrapRef, nearViewport, stageHeight };
}
