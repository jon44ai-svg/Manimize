import { useState } from "react";
import { toastForSaveResult } from "../platform/index";
import type { SaveFileResult } from "../platform/index";
import { canShareExportFile, manifestFilename, saveExportBlob, shareExportFile } from "./fileShare";
import type { ExportResult } from "./types";

/**
 * Finished-export actions: save, manifest sidecar, share. All go
 * through the platform save port (a button, not a blob anchor —
 * Android WebView ignores anchor downloads) and toast the outcome.
 */

export interface ExportResultActionsProps {
  readonly result: ExportResult;
}

function noteFor(result: SaveFileResult): string {
  switch (result.kind) {
    case "saved":
      return `Saved ${result.detail}`;
    case "shared":
      return "Shared.";
    case "copied":
      return result.detail;
    case "cancelled":
      return "Share cancelled.";
    case "failed":
      return result.detail;
  }
}

export function ExportResultActions(props: ExportResultActionsProps) {
  const [note, setNote] = useState<string | null>(null);
  const { result } = props;
  const run = (action: Promise<SaveFileResult>) => {
    void action.then((outcome) => setNote(noteFor(toastForSaveResult(outcome))));
  };
  return (
    <>
      <button
        type="button"
        className="export-download"
        data-testid="export-download"
        onClick={() => run(saveExportBlob(result.blob, result.filename))}
      >
        Download {result.filename}
      </button>
      <button
        type="button"
        data-testid="export-manifest-download"
        onClick={() => run(saveExportBlob(result.manifestBlob, manifestFilename(result)))}
      >
        Manifest
      </button>
      {canShareExportFile(result) && (
        <button
          type="button"
          data-testid="export-share"
          onClick={() => run(shareExportFile(result))}
        >
          Share file
        </button>
      )}
      {note !== null && <span className="export-note">{note}</span>}
    </>
  );
}
