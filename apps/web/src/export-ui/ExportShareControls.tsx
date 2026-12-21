import { useState } from "react";
import type { Scene } from "@manimize/ir";
import type { NarrationArtifactInput } from "../artifact-ui/narrationScript";
import type { ViewTransform } from "../chat/viewTransform";
import { ExportPanel } from "./ExportPanel";

/**
 * Stage-row entry points: Export and Share both open the one panel
 * (share-link copy lives inside it). Mounted by SceneStage; also reused
 * on the share-link landing page, so a shared scene can be re-exported.
 */

export interface ExportShareControlsProps {
  readonly scene: Scene;
  readonly narrationArtifact?: NarrationArtifactInput | null;
  readonly params: Readonly<Record<string, number>>;
  readonly view: ViewTransform;
  readonly pngAtSeconds: number;
}

export function ExportShareControls(props: ExportShareControlsProps) {
  const [panelOpen, setPanelOpen] = useState(false);
  return (
    <>
      <div className="scene-controls">
        <button
          type="button"
          data-testid="export-open"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((open) => !open)}
        >
          Export
        </button>
        <button
          type="button"
          data-testid="share-open"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen(true)}
        >
          Share
        </button>
      </div>
      {panelOpen && (
        <ExportPanel
          scene={props.scene}
          narrationArtifact={props.narrationArtifact ?? null}
          params={props.params}
          view={props.view}
          pngAtSeconds={props.pngAtSeconds}
          onClose={() => setPanelOpen(false)}
        />
      )}
    </>
  );
}
