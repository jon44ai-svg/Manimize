import { useState } from "react";
import type { Artifact, ArtifactPreview } from "./artifactAdapter";

export interface PendingImport {
  readonly artifact: Artifact;
  readonly preview: ArtifactPreview;
  readonly filename: string;
}

/** Drag-drop target for a .manimize.json artifact file. */
export function ArtifactDropzone(props: { onFile(file: File): void; onEmptyDrop(): void }) {
  const [dragActive, setDragActive] = useState(false);
  return (
    <div
      className={`artifact-dropzone${dragActive ? " artifact-dropzone-active" : ""}`}
      data-testid="artifact-dropzone"
      onDragOver={(event) => {
        event.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragActive(false);
        const file = event.dataTransfer.files[0];
        if (file === undefined) props.onEmptyDrop();
        else props.onFile(file);
      }}
    >
      Drop a .manimize.json artifact file here, or use Import artifact.
    </div>
  );
}

/** Import preview: title + diagram/text counts, Adopt or Cancel. */
export function ImportPreviewModal(props: {
  readonly pending: PendingImport;
  onAdopt(): void;
  onCancel(): void;
}) {
  const { preview, filename } = props.pending;
  return (
    <div className="artifact-import-overlay">
      <div
        className="artifact-import-modal"
        data-testid="artifact-import-preview"
        role="dialog"
        aria-modal="true"
        aria-label={`Import preview: ${preview.title}`}
      >
        <h3>{preview.title}</h3>
        <p data-testid="artifact-import-counts">
          {preview.diagramCount} {preview.diagramCount === 1 ? "diagram" : "diagrams"} ·{" "}
          {preview.textBlockCount} {preview.textBlockCount === 1 ? "text block" : "text blocks"} ·
          from {filename}
        </p>
        <p>Adopting replaces the artifact shown in this conversation.</p>
        <div className="artifact-actions">
          <button type="button" data-testid="artifact-import-adopt" onClick={props.onAdopt}>
            Adopt
          </button>
          <button type="button" data-testid="artifact-import-cancel" onClick={props.onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
