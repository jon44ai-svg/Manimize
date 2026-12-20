import { useEffect, useState } from "react";
import { ELAPSED_TICK_MS } from "../chat/config";

export interface FetchStatusProps {
  /** Epoch ms the fetch started; null when idle. */
  readonly fetchingSince: number | null;
  readonly what: string;
  readonly error: string | null;
  /** Cache/built-in provenance label shown while not live. */
  readonly sourceLabel: string | null;
  /** Prefix for cancel/retry testids (several mounts can coexist). */
  readonly testIdPrefix: string;
  onCancel(): void;
  onRetry(): void;
}

/**
 * Discovery-fetch status: elapsed progress + cancel while running,
 * named error + retry on failure, stale/built-in provenance otherwise.
 * A fetch must never look stuck with no way out (2026-12-20).
 */
export function FetchStatus(props: FetchStatusProps) {
  const [now, setNow] = useState(() => Date.now());
  const fetching = props.fetchingSince !== null;
  useEffect(() => {
    if (!fetching) return;
    const timer = window.setInterval(() => setNow(Date.now()), ELAPSED_TICK_MS);
    return () => window.clearInterval(timer);
  }, [fetching]);

  if (props.fetchingSince !== null) {
    const seconds = Math.max(0, Math.floor((now - props.fetchingSince) / 1000));
    return (
      <span className="fetch-status" role="status">
        Fetching {props.what}… {seconds}s{" "}
        <button type="button" data-testid={`${props.testIdPrefix}-cancel`} onClick={props.onCancel}>
          Cancel
        </button>
      </span>
    );
  }
  return (
    <>
      {props.error !== null && (
        <span className="settings-error" role="alert">
          {props.error}{" "}
          <button type="button" data-testid={`${props.testIdPrefix}-retry`} onClick={props.onRetry}>
            Retry
          </button>
        </span>
      )}
      {props.sourceLabel !== null && (
        <span className="fetch-status" role="status">
          {props.sourceLabel}
        </span>
      )}
    </>
  );
}
