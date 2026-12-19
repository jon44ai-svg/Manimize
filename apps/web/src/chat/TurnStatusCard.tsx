import { turnSummary } from "./turnStatus";
import type { TurnStatusView } from "./types";

/**
 * Collapsed per-turn status (Open WebUI StatusHistory pattern): one
 * summary line — outcome, attempts/repairs, elapsed, provider — with
 * expandable detail (status trail, issues, provider metadata, raw
 * output). Replaces repeated error bubbles in history.
 */
export function TurnStatusCard({ turn }: { readonly turn: TurnStatusView }) {
  const failed = turn.outcome === "failed";
  return (
    <details
      className={`turn-status-card${failed ? " turn-status-failed" : ""}`}
      data-testid="turn-status-card"
    >
      <summary>{turnSummary(turn)}</summary>
      <div className="turn-status-detail">
        {turn.detail.map((line, index) => (
          <p key={index}>{line}</p>
        ))}
      </div>
    </details>
  );
}
