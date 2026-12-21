import { useState } from "react";
import { starterScene } from "../chat/starterScene";
import { artifactAdapter, type Artifact } from "./artifactAdapter";
import { ArtifactAddRow, ArtifactBlockList, ArtifactJumpNav } from "./ArtifactBlockList";
import { ArtifactPromptEditor } from "./ArtifactPromptEditor";
import { ArtifactStatusLine, type ArtifactStatus } from "./ArtifactStatusLine";
import {
  appendDiagramBlock,
  appendTextBlock,
  diagramBlocks,
  withArtifactPrompt,
  withArtifactTitle,
} from "./artifactBlocks";
import { ImportArtifact } from "./ImportArtifact";
import { NarrationPanel } from "./narrationPanel";
import "./artifact.css";

export interface ArtifactViewProps {
  readonly artifact: Artifact;
  onArtifactChange(artifact: Artifact): void;
}

/**
 * Artifact document view: title, export/import, diagram jump nav, the
 * ordered text/diagram blocks, add-block row, and the artifact prompt
 * editor. All edits flow up through onArtifactChange; persistence is
 * the adapter/integrator's job (stream C conversation.artifact).
 */
export function ArtifactView(props: ArtifactViewProps) {
  const { artifact } = props;
  const [status, setStatus] = useState<ArtifactStatus | null>(null);
  const diagrams = diagramBlocks(artifact);

  const exportArtifact = async (): Promise<void> => {
    setStatus({ kind: "info", message: "Preparing artifact file…" });
    const result = await artifactAdapter.saveArtifactFile(artifact);
    setStatus(
      result.ok
        ? { kind: "ok", message: `Exported ${result.filename}.` }
        : { kind: "error", message: `Export failed: ${result.error}` },
    );
  };

  const addDiagram = (): void => {
    const blockId = artifactAdapter.newBlockId();
    const scene = { ...starterScene(), id: blockId, title: "New diagram" };
    props.onArtifactChange(appendDiagramBlock(artifact, blockId, scene));
    setStatus({ kind: "ok", message: "Diagram added at the end — rename it in its card." });
  };

  return (
    <section className="artifact-view" data-testid="artifact-view" aria-label="Artifact">
      <div className="artifact-view-head">
        <span className="artifact-view-kicker">Artifact</span>
        <input
          className="artifact-title-input"
          data-testid="artifact-title"
          aria-label="Artifact title"
          value={artifact.title}
          onChange={(event) =>
            props.onArtifactChange(withArtifactTitle(artifact, event.target.value))
          }
        />
      </div>
      <div className="artifact-actions">
        <button type="button" data-testid="artifact-export" onClick={() => void exportArtifact()}>
          Export artifact
        </button>
      </div>
      <ImportArtifact onAdopt={props.onArtifactChange} onStatus={setStatus} />
      <ArtifactStatusLine status={status} />
      <NarrationPanel artifact={artifact} onArtifactChange={props.onArtifactChange} />
      {diagrams.length > 0 && <ArtifactJumpNav diagrams={diagrams} />}
      <ArtifactBlockList
        artifact={artifact}
        onArtifactChange={props.onArtifactChange}
        onStatus={setStatus}
      />
      <ArtifactAddRow
        onAddText={() =>
          props.onArtifactChange(appendTextBlock(artifact, artifactAdapter.newBlockId()))
        }
        onAddDiagram={addDiagram}
      />
      <ArtifactPromptEditor
        prompt={artifact.prompt}
        onPromptChange={(prompt) => props.onArtifactChange(withArtifactPrompt(artifact, prompt))}
      />
    </section>
  );
}
