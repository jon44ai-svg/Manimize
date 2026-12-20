import { useState } from "react";
import { SceneStage, type SceneStageProps } from "../chat/SceneStage";
import type { Artifact } from "./artifactAdapter";
import { ArtifactStatusLine, type ArtifactStatus } from "./ArtifactStatusLine";
import { ArtifactView } from "./ArtifactView";
import { ImportArtifact } from "./ImportArtifact";
import "./artifact.css";

export interface StageSlotProps extends SceneStageProps {
  readonly artifact: Artifact | null;
  onArtifactChange(artifact: Artifact): void;
}

/**
 * Stage tab content: the artifact document when the conversation has an
 * artifact, otherwise the existing single-scene stage plus an artifact
 * import bar so a .manimize.json file can be adopted from empty state.
 */
export function StageSlot(props: StageSlotProps) {
  const [status, setStatus] = useState<ArtifactStatus | null>(null);
  if (props.artifact !== null) {
    return <ArtifactView artifact={props.artifact} onArtifactChange={props.onArtifactChange} />;
  }
  return (
    <>
      <SceneStage
        scene={props.scene}
        previewScene={props.previewScene}
        canUndo={props.canUndo}
        canRedo={props.canRedo}
        onUndo={props.onUndo}
        onRedo={props.onRedo}
        {...(props.onSceneChange === undefined ? {} : { onSceneChange: props.onSceneChange })}
      />
      <div className="artifact-import-bar">
        <ImportArtifact onAdopt={props.onArtifactChange} onStatus={setStatus} />
        <ArtifactStatusLine status={status} />
      </div>
    </>
  );
}
