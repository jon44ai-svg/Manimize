import { useState } from "react";
import { canShareExportFile, downloadBlob, manifestFilename, shareExportFile } from "./fileShare";
import type { ExportResult } from "./types";

/** Finished-export actions: download, manifest sidecar, Web Share. */

export interface ExportResultActionsProps {
  readonly result: ExportResult;
  readonly downloadUrl: string;
}

export function ExportResultActions(props: ExportResultActionsProps) {
  const [note, setNote] = useState<string | null>(null);
  const { result } = props;
  return (
    <>
      <a
        className="export-download"
        data-testid="export-download"
        href={props.downloadUrl}
        download={result.filename}
      >
        Download {result.filename}
      </a>
      <button
        type="button"
        data-testid="export-manifest-download"
        onClick={() => downloadBlob(result.manifestBlob, manifestFilename(result))}
      >
        Manifest
      </button>
      {canShareExportFile(result) && (
        <button
          type="button"
          data-testid="export-share"
          onClick={() =>
            void shareExportFile(result).then((outcome) =>
              setNote(
                outcome === "shared"
                  ? "Shared."
                  : outcome === "cancelled"
                    ? null
                    : "Sharing is unavailable here — use Download.",
              ),
            )
          }
        >
          Share file
        </button>
      )}
      {note !== null && <span className="export-note">{note}</span>}
    </>
  );
}
