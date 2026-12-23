import "./controls.css";

interface ToggleProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly label?: string;
  readonly ariaLabel?: string;
  readonly testId?: string;
  readonly disabled?: boolean;
}

/** Switch generalizing the provider on/off toggle (providerToggle.css). */
export function Toggle(props: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.ariaLabel ?? props.label}
      data-testid={props.testId}
      className={props.checked ? "ctl-toggle ctl-toggle-on" : "ctl-toggle"}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    >
      <span className="ctl-toggle-track" aria-hidden="true">
        <span className="ctl-toggle-thumb" />
      </span>
      {props.label !== undefined && <span className="ctl-toggle-label">{props.label}</span>}
    </button>
  );
}
