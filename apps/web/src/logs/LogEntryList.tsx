import { useState } from "react";
import { LOG_KINDS, type LogEntry, type LogKind } from "./types";

type KindFilter = LogKind | "all";

function timeLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

function metaParts(entry: LogEntry): string[] {
  const parts: string[] = [];
  if (entry.provider !== null) {
    parts.push(entry.model === null ? entry.provider : `${entry.provider} · ${entry.model}`);
  }
  if (entry.outcome !== null) parts.push(entry.outcome);
  if (entry.attempts !== null)
    parts.push(`${entry.attempts} attempt${entry.attempts === 1 ? "" : "s"}`);
  if (entry.durationMs !== null) parts.push(`${(entry.durationMs / 1000).toFixed(1)}s`);
  if (entry.costUsd !== null) parts.push(`$${entry.costUsd.toFixed(4)}`);
  if (entry.usage !== null) {
    parts.push(`${entry.usage.inputTokens ?? "—"} in · ${entry.usage.outputTokens ?? "—"} out`);
  }
  if (entry.structuredMode !== null) parts.push(entry.structuredMode);
  if (entry.degradation !== null) parts.push(`degraded: ${entry.degradation}`);
  return parts;
}

function matches(entry: LogEntry, kind: KindFilter, query: string): boolean {
  if (kind !== "all" && entry.kind !== kind) return false;
  if (query === "") return true;
  const haystack = [
    entry.message,
    entry.provider ?? "",
    entry.model ?? "",
    entry.outcome ?? "",
    entry.kind,
    ...entry.validationErrors,
    ...entry.autoFixes,
  ]
    .join("\n")
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function LogEntryView({ entry }: { readonly entry: LogEntry }) {
  const meta = metaParts(entry);
  return (
    <article className="log-entry">
      <header>
        <span className={`log-kind-badge log-kind-${entry.kind}`}>{entry.kind}</span>
        <span className="log-entry-time">{timeLabel(entry.ts)}</span>
      </header>
      {entry.message !== "" && <p className="log-entry-message">{entry.message}</p>}
      {meta.length > 0 && <p className="log-entry-meta">{meta.join(" · ")}</p>}
      {entry.validationErrors.map((error, index) => (
        <p key={`validation-${index}`} className="log-entry-issue">
          Validation: {error}
        </p>
      ))}
      {entry.autoFixes.map((fix, index) => (
        <p key={`fix-${index}`} className="log-entry-issue">
          Auto-fix: {fix}
        </p>
      ))}
    </article>
  );
}

export interface LogEntryListProps {
  readonly entries: readonly LogEntry[];
  readonly testId: string;
  readonly emptyText: string;
}

/** Read-only log list (newest first) with kind filter + text search. */
export function LogEntryList(props: LogEntryListProps) {
  const [kind, setKind] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const visible = [...props.entries].reverse().filter((entry) => matches(entry, kind, query));
  return (
    <div className="log-entry-list" data-testid={props.testId}>
      <div className="log-list-controls">
        <label>
          Kind{" "}
          <select
            data-testid={`${props.testId}-kind`}
            value={kind}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setKind(LOG_KINDS.find((candidate) => candidate === value) ?? "all");
            }}
          >
            <option value="all">All</option>
            {LOG_KINDS.map((candidate) => (
              <option key={candidate} value={candidate}>
                {candidate}
              </option>
            ))}
          </select>
        </label>
        <input
          type="search"
          data-testid={`${props.testId}-search`}
          placeholder="Search logs"
          aria-label="Search logs"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </div>
      {visible.length === 0 && <p className="log-list-empty">{props.emptyText}</p>}
      {visible.map((entry) => (
        <LogEntryView key={entry.id} entry={entry} />
      ))}
    </div>
  );
}
