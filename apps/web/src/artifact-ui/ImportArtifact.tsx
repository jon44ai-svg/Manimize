import { useRef, useState } from "react";
import { artifactAdapter, type Artifact } from "./artifactAdapter";
import { ArtifactDropzone, ImportPreviewModal, type PendingImport } from "./ArtifactImportParts";
import type { ArtifactStatus } from "./ArtifactStatusLine";

export interface ImportArtifactProps {
  onAdopt(artifact: Artifact): void;
  onStatus(status: ArtifactStatus): void;
}

/**
 * Import an artifact file: file picker + drag-drop, then a preview
 * modal (title, diagram/text counts) with Adopt/Cancel. Every outcome
 * — unreadable file, invalid artifact, cancel, adopt — is reported
 * through onStatus; nothing fails silently.
 */
export function ImportArtifact(props: ImportArtifactProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);

  const handleFile = (file: File): void => {
    void readArtifactFile(file, setPending, props.onStatus);
  };

  const adopt = (): void => {
    if (pending === null) return;
    props.onAdopt(pending.artifact);
    props.onStatus({ kind: "ok", message: `Imported artifact “${pending.preview.title}”.` });
    setPending(null);
  };

  const cancel = (): void => {
    setPending(null);
    props.onStatus({ kind: "info", message: "Import cancelled — nothing changed." });
  };

  return (
    <>
      <div className="artifact-import-actions">
        <button
          type="button"
          data-testid="artifact-import-open"
          onClick={() => inputRef.current?.click()}
        >
          Import artifact
        </button>
        <input
          ref={inputRef}
          className="artifact-import-input"
          data-testid="artifact-import-input"
          type="file"
          accept=".json,application/json"
          aria-label="Import artifact file (.manimize.json)"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file !== undefined) handleFile(file);
          }}
        />
      </div>
      <ArtifactDropzone
        onFile={handleFile}
        onEmptyDrop={() =>
          props.onStatus({ kind: "error", message: "That drop contained no file." })
        }
      />
      {pending !== null && (
        <ImportPreviewModal pending={pending} onAdopt={adopt} onCancel={cancel} />
      )}
    </>
  );
}

/** Read + parse a picked/dropped file into a pending import or an error status. */
async function readArtifactFile(
  file: File,
  setPending: (pending: PendingImport) => void,
  onStatus: (status: ArtifactStatus) => void,
): Promise<void> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    onStatus({ kind: "error", message: `Could not read “${file.name}”.` });
    return;
  }
  const parsed = await artifactAdapter.parseArtifactFile(text);
  if (!parsed.ok) {
    onStatus({ kind: "error", message: `Import failed: ${parsed.error}` });
    return;
  }
  setPending({ artifact: parsed.artifact, preview: parsed.preview, filename: file.name });
  onStatus({ kind: "info", message: `Review “${parsed.preview.title}” before adopting it.` });
}
