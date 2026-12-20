import { useState } from "react";
import { copyLogs, downloadLogs, shareLogs, type LogExportOutcome } from "./actions";
import { LOG_FEEDBACK_MS } from "./config";
import { LogEntryList } from "./LogEntryList";
import { LogsImportControls } from "./LogsImportControls";
import { logStore } from "./store";
import { parseImportedLogs } from "./transfer";
import type { ImportLogsResult } from "./types";
import { useLogEntries } from "./useLogEntries";
import "./logs.css";

type ImportedView = Extract<ImportLogsResult, { readonly ok: true }>;

const FEEDBACK: Readonly<Partial<Record<LogExportOutcome, string>>> = {
  downloaded: "Downloaded",
  shared: "Shared",
  copied: "Copied",
};

/**
 * Inspector "Logs" section: export the local ring buffer (download /
 * share / copy), import a log file or pasted JSON to view it read-only
 * (filter + search), and browse/clear current entries. Imported logs are
 * view-only — they never merge into the local store.
 */
export function LogsPanel() {
  const entries = useLogEntries();
  const [feedback, setFeedback] = useState("");
  const [imported, setImported] = useState<ImportedView | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const showOutcome = (outcome: LogExportOutcome) => {
    setFeedback(FEEDBACK[outcome] ?? "Unavailable");
    window.setTimeout(() => setFeedback(""), LOG_FEEDBACK_MS);
  };

  const clearLogs = () => {
    logStore.clear();
    setFeedback("Cleared");
  };

  const applyImport = (text: string) => {
    const result = parseImportedLogs(text);
    setImported(result.ok ? result : null);
    setImportError(result.ok ? null : result.error);
  };

  const lastTurn = imported?.lastTurn ?? null;
  return (
    <section className="logs-panel" data-testid="logs-panel" aria-label="Logs">
      <h3>Logs</h3>
      <p className="logs-panel-meta">
        {entries.length} entr{entries.length === 1 ? "y" : "ies"} stored locally. Exports never
        contain API keys.
      </p>
      <LogsExportActions feedback={feedback} onOutcome={showOutcome} onClear={clearLogs} />
      <LogsImportControls
        onImportText={applyImport}
        onReadError={setImportError}
        importError={importError}
      />
      {imported !== null && <ImportedLogsView imported={imported} lastTurn={lastTurn} />}
      <h4>Current logs</h4>
      <LogEntryList entries={entries} testId="current-log-list" emptyText="No log entries yet." />
    </section>
  );
}

function ImportedLogsView(props: {
  readonly imported: ImportedView;
  readonly lastTurn: ImportedView["lastTurn"];
}) {
  const { imported, lastTurn } = props;
  return (
    <div className="logs-imported" data-testid="logs-imported">
      <h4>
        Imported logs ({imported.entries.length} entries
        {imported.droppedCount > 0 ? `, ${imported.droppedCount} dropped` : ""})
      </h4>
      {lastTurn !== null && (
        <p className="logs-panel-meta">
          Last turn: {lastTurn.outcome ?? lastTurn.kind} · {lastTurn.provider ?? "—"}
          {lastTurn.model === null ? "" : ` · ${lastTurn.model}`} — {lastTurn.message}
        </p>
      )}
      <LogEntryList
        entries={imported.entries}
        testId="imported-log-list"
        emptyText="No imported entries match."
      />
    </div>
  );
}

function LogsExportActions(props: {
  readonly feedback: string;
  onOutcome(outcome: LogExportOutcome): void;
  onClear(): void;
}) {
  return (
    <div className="logs-panel-actions">
      <button
        type="button"
        data-testid="logs-download"
        onClick={() => props.onOutcome(downloadLogs())}
      >
        Download
      </button>
      <button
        type="button"
        data-testid="logs-share"
        onClick={() => void shareLogs().then(props.onOutcome)}
      >
        Share
      </button>
      <button
        type="button"
        data-testid="logs-copy"
        onClick={() => void copyLogs().then(props.onOutcome)}
      >
        Copy
      </button>
      <button type="button" data-testid="logs-clear" onClick={props.onClear}>
        Clear
      </button>
      {props.feedback !== "" && <span className="logs-panel-feedback">{props.feedback}</span>}
    </div>
  );
}
