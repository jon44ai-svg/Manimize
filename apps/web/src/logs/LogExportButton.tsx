import { useRef, useState } from "react";
import { toastForSaveResult } from "../platform/index";
import { exportLogsOneTap } from "./actions";
import type { LogExportOutcome } from "./actions";
import { LOG_FEEDBACK_MS } from "./config";
import type { LogEntryInput } from "./types";
import "./logs.css";

const OUTCOME_LABELS: Readonly<Record<LogExportOutcome["kind"], string>> = {
  shared: "Shared",
  saved: "Saved",
  copied: "Copied",
  cancelled: "Export logs",
  failed: "Export failed",
};

export interface LogExportButtonProps {
  /**
   * Entry recorded (once, on first tap) before exporting, so the error
   * this button sits on is guaranteed to be in the exported file even
   * before pipeline turn-event wiring lands. Null exports as-is.
   */
  readonly pendingEntry: LogEntryInput | null;
  readonly testId?: string;
}

/** One-tap "Export logs": share sheet when supported, else download. */
export function LogExportButton(props: LogExportButtonProps) {
  const [label, setLabel] = useState("Export logs");
  const [busy, setBusy] = useState(false);
  const recordedRef = useRef(false);

  const onClick = () => {
    const pending = recordedRef.current ? null : props.pendingEntry;
    recordedRef.current = true;
    setBusy(true);
    setLabel("Exporting…");
    void exportLogsOneTap(pending).then((outcome) => {
      setBusy(false);
      toastForSaveResult(outcome);
      setLabel(OUTCOME_LABELS[outcome.kind]);
      window.setTimeout(() => setLabel("Export logs"), LOG_FEEDBACK_MS);
    });
  };

  return (
    <button
      type="button"
      className="log-export-button"
      data-testid={props.testId ?? "export-logs"}
      disabled={busy}
      onClick={onClick}
    >
      {label}
    </button>
  );
}
