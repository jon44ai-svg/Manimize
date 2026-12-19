import { useState } from "react";
import type { ConnectionTestResult } from "./connectionTests";

export interface TestActionProps {
  readonly testId: string;
  readonly resultTestId: string;
  readonly label: string;
  readonly busyLabel: string;
  run(): Promise<ConnectionTestResult>;
}

/** A settings test button + its inline, announced result. */
export function TestAction(props: TestActionProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConnectionTestResult | null>(null);

  const run = () => {
    setBusy(true);
    setResult(null);
    void props
      .run()
      .then(setResult)
      .catch(() => setResult({ ok: false, headline: "Test could not run", detail: "Try again." }))
      .finally(() => setBusy(false));
  };

  return (
    <div className="settings-test">
      <button type="button" data-testid={props.testId} disabled={busy} onClick={run}>
        {busy ? props.busyLabel : props.label}
      </button>
      {result !== null && (
        <p
          className={
            result.ok
              ? "settings-test-result settings-test-ok"
              : "settings-test-result settings-test-failed"
          }
          data-testid={props.resultTestId}
          role="status"
        >
          <strong>{result.headline}</strong>
          {result.detail !== null && <span> {result.detail}</span>}
        </p>
      )}
    </div>
  );
}
