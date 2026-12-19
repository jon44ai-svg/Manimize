import { useState } from "react";

export interface KeyFieldProps {
  readonly label: string;
  readonly testId: string;
  readonly value: string;
  readonly hasSavedKey: boolean;
  readonly savedPlaceholder: string;
  readonly emptyPlaceholder: string;
  readonly disabled: boolean;
  onChange(value: string): void;
}

/**
 * Masked API-key input with an explicit show/hide toggle. The value is the
 * user's own draft (existing masked behavior); saved keys are never
 * rendered back — the placeholder only says one exists on this device.
 */
export function KeyField(props: KeyFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="settings-field">
      <span>{props.label}</span>
      <div className="settings-key-row">
        <input
          type={visible ? "text" : "password"}
          data-testid={props.testId}
          value={props.value}
          disabled={props.disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder={props.hasSavedKey ? props.savedPlaceholder : props.emptyPlaceholder}
          onChange={(event) => props.onChange(event.target.value)}
        />
        <button
          type="button"
          className="settings-key-toggle"
          data-testid={`${props.testId}-toggle`}
          aria-pressed={visible}
          disabled={props.disabled}
          onClick={() => setVisible((prev) => !prev)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
