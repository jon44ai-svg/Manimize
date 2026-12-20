import { useState } from "react";
import "./providerToggle.css";
import { filterProviderRows, type ProviderRow } from "./providerVisibility";

export interface ProviderToggleListProps {
  readonly rows: readonly ProviderRow[];
  /** Container test id (keeps the old provider-select e2e contract). */
  readonly testId: string;
  readonly searchLabel: string;
  /** Unambiguous key state of the selected row, e.g. "Key set ••••". */
  readonly selectedKeyState: string;
  /** Selection (not toggling) is locked, e.g. decision model switched off. */
  readonly selectionDisabled: boolean;
  onSelect(id: string): void;
  /** Returns a refusal message when the last-enabled guard blocks, else null. */
  onToggle(id: string, enabled: boolean): string | null;
}

/**
 * Compact provider rows with search + enable/disable switch per provider
 * (Open WebUI connections pattern). Disabled providers stay visible here so
 * they can be re-enabled, but are hidden from the chat model selector.
 */
export function ProviderToggleList(props: ProviderToggleListProps) {
  const [query, setQuery] = useState("");
  // Guard refusal tagged with the enabled count it happened at, so the
  // banner disappears once the state that caused it changes.
  const [guard, setGuard] = useState<{ message: string; enabledCount: number } | null>(null);
  const visible = filterProviderRows(props.rows, query);
  const enabledCount = props.rows.filter((row) => row.enabled).length;

  const toggle = (row: ProviderRow, enabled: boolean): void => {
    const message = props.onToggle(row.id, enabled);
    setGuard(message === null ? null : { message, enabledCount });
  };
  const guardMessage = guard !== null && guard.enabledCount === enabledCount ? guard.message : null;

  return (
    <div className="provider-toggle-list" data-testid={props.testId}>
      <input
        type="search"
        className="provider-search"
        data-testid={`${props.testId}-search`}
        aria-label={props.searchLabel}
        placeholder={props.searchLabel}
        value={query}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setQuery(event.target.value)}
      />
      <p className="provider-toggle-count">
        {enabledCount} of {props.rows.length} enabled — disabled providers are hidden from the chat
        model selector.
      </p>
      <ul className="provider-rows">
        {visible.map((row) => (
          <ProviderToggleRow
            key={row.id}
            row={row}
            testId={props.testId}
            selectedKeyState={props.selectedKeyState}
            selectionDisabled={props.selectionDisabled}
            onSelect={props.onSelect}
            onToggle={toggle}
          />
        ))}
      </ul>
      {visible.length === 0 && <p className="provider-toggle-count">No providers match.</p>}
      {guardMessage !== null && (
        <p className="settings-error" role="alert" data-testid={`${props.testId}-guard`}>
          {guardMessage}
        </p>
      )}
    </div>
  );
}

interface ProviderToggleRowProps {
  readonly row: ProviderRow;
  readonly testId: string;
  readonly selectedKeyState: string;
  readonly selectionDisabled: boolean;
  onSelect(id: string): void;
  onToggle(row: ProviderRow, enabled: boolean): void;
}

function ProviderToggleRow(props: ProviderToggleRowProps) {
  const { row } = props;
  const keyHint = row.selected
    ? props.selectedKeyState
    : row.requiresKey
      ? "Needs key"
      : "No key needed";
  return (
    <li
      className={`provider-row${row.enabled ? "" : " provider-row-disabled"}${
        row.selected ? " provider-row-selected" : ""
      }`}
    >
      <button
        type="button"
        className="provider-row-main"
        data-testid={`${props.testId}-option-${row.id}`}
        aria-pressed={row.selected}
        disabled={!row.enabled || props.selectionDisabled}
        onClick={() => props.onSelect(row.id)}
      >
        <span className="provider-row-name">{row.name}</span>
        <span className="provider-row-key">{keyHint}</span>
      </button>
      <label className="provider-switch">
        <input
          type="checkbox"
          role="switch"
          data-testid={`${props.testId}-toggle-${row.id}`}
          aria-label={`Enable ${row.name}`}
          checked={row.enabled}
          onChange={(event) => props.onToggle(row, event.target.checked)}
        />
        <span aria-hidden="true" />
      </label>
    </li>
  );
}
