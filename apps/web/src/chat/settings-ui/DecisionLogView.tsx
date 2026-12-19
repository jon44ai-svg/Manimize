import type { DecisionLogEntry } from "@manimize/llm";
import {
  decisionPointLabel,
  groupDecisionLog,
  sortedDistribution,
  topChoice,
} from "./inspectorModel";

function percent(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function DecisionEntryView({ entry }: { readonly entry: DecisionLogEntry }) {
  const top = topChoice(entry.probabilities);
  const distribution = sortedDistribution(entry.probabilities);
  return (
    <article className="decision-entry">
      <header>
        <strong>{decisionPointLabel(entry.point)}</strong>
        <span
          className={
            entry.source === "jev"
              ? "decision-source-badge decision-source-model"
              : "decision-source-badge"
          }
        >
          {entry.source === "jev" ? "decision model" : "heuristic"}
        </span>
      </header>
      <p className="decision-entry-top">
        {top === null ? (
          entry.summary
        ) : (
          <>
            <strong>{top.label}</strong>
            {distribution.length === 1 ? " probability " : " · "}
            {percent(top.probability)}
            <span className="decision-entry-meta">
              {" "}
              · {entry.latencyMs.toFixed(0)}ms · {timeLabel(entry.at)}
            </span>
          </>
        )}
      </p>
      {top !== null && entry.summary.length > 0 && (
        <p className="decision-entry-summary">{entry.summary}</p>
      )}
      {distribution.length > 1 && (
        <details className="decision-distribution">
          <summary>Full distribution</summary>
          <ul className="decision-probabilities">
            {distribution.map(({ label, probability }) => (
              <li key={label}>
                <span>{label}</span>
                <span className="decision-bar" aria-hidden="true">
                  <span className="decision-bar-fill" style={{ width: percent(probability) }} />
                </span>
                <span>{percent(probability)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

/**
 * Decision log grouped per generation turn (see inspectorModel for the
 * grouping rule — entries have timestamps/point ids but no turn id).
 */
export function DecisionLogView({
  decisionLog,
}: {
  readonly decisionLog: readonly DecisionLogEntry[];
}) {
  const groups = groupDecisionLog(decisionLog);
  const totalTurns = groups.length;
  return (
    <div className="decision-log" data-testid="decision-log">
      {decisionLog.length === 0 && (
        <p className="decision-log-empty">
          No decisions yet. Routing, template ranking, repair, and quality checks will appear here
          with their probabilities.
        </p>
      )}
      {groups.map((group, index) => (
        <section key={group.id} className="decision-turn">
          <h4>
            Turn {totalTurns - index} · {timeLabel(group.startedAt)} · {group.entries.length}{" "}
            decision{group.entries.length === 1 ? "" : "s"}
            {group.modelCount > 0 ? ` · ${group.modelCount} by decision model` : ""}
            {group.heuristicCount > 0 ? ` · ${group.heuristicCount} heuristic` : ""}
          </h4>
          {group.entries.map((entry) => (
            <DecisionEntryView key={entry.id} entry={entry} />
          ))}
        </section>
      ))}
    </div>
  );
}
