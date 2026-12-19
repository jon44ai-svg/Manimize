import type { PythonRunView } from "./types";

const STATUS_LABELS: Readonly<Record<PythonRunView["status"], string>> = {
  ok: "Python ran OK",
  error: "Python failed",
  unavailable: "Python unavailable here",
};

/**
 * Python escape-hatch card on a chat turn: run status in the summary,
 * the exact code the model wrote (scrollable, never wrapped into
 * unreadability on a phone), and the structured error when it failed.
 * Open by default — the code is the point of the turn.
 */
export function PythonCodeCard({ python }: { readonly python: PythonRunView }) {
  const duration = python.durationMs !== null ? ` · ${(python.durationMs / 1000).toFixed(1)}s` : "";
  return (
    <details
      className={`python-code-card${python.status === "ok" ? "" : " python-code-failed"}`}
      data-testid="python-code-card"
      open
    >
      <summary data-testid="python-run-status">
        {STATUS_LABELS[python.status]}
        {duration}
      </summary>
      {python.message !== null && <p className="python-code-error">{python.message}</p>}
      <pre className="python-code-body">
        <code>{python.code}</code>
      </pre>
    </details>
  );
}
