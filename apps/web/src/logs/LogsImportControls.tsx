import { useState } from "react";

export interface LogsImportControlsProps {
  /** Raw log JSON text from a chosen file or the paste box. */
  onImportText(text: string): void;
  onReadError(message: string): void;
  readonly importError: string | null;
}

/** Import a log export from a file or pasted JSON (view-only, see LogsPanel). */
export function LogsImportControls(props: LogsImportControlsProps) {
  const [pasteText, setPasteText] = useState("");

  const onFile = (file: File | undefined) => {
    if (file === undefined) return;
    void file
      .text()
      .then(props.onImportText)
      .catch(() => props.onReadError("Could not read that file."));
  };

  return (
    <div className="logs-import">
      <h4>Import logs</h4>
      <label className="ctl-file-label">
        Choose log file…
        <input
          type="file"
          accept="application/json,.json"
          data-testid="logs-import-file"
          aria-label="Import log file"
          className="ctl-file-input"
          onChange={(event) => onFile(event.currentTarget.files?.[0])}
        />
      </label>
      <textarea
        data-testid="logs-import-paste"
        placeholder="…or paste exported log JSON"
        aria-label="Paste exported log JSON"
        value={pasteText}
        onChange={(event) => setPasteText(event.currentTarget.value)}
      />
      <button
        type="button"
        data-testid="logs-import-paste-button"
        disabled={pasteText.trim() === ""}
        onClick={() => props.onImportText(pasteText)}
      >
        View pasted logs
      </button>
      {props.importError !== null && (
        <p className="logs-import-error" role="alert" data-testid="logs-import-error">
          {props.importError}
        </p>
      )}
    </div>
  );
}
