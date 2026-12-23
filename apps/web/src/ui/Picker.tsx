import { useEffect, useRef, useState } from "react";
import "./controls.css";

/** App-styled controls replacing every native/default UI element
 *  (select, checkbox, window.confirm) — Jon, 2026-12-24. One picker,
 *  one toggle, one confirm dialog for the whole app. */

interface PickerOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

interface PickerProps {
  readonly value: string;
  readonly options: readonly PickerOption[];
  readonly onChange: (value: string) => void;
  readonly testId?: string;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly disabled?: boolean;
}

export function Picker(props: PickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = props.options.find((option) => option.value === props.value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        rootRef.current !== null &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`ctl-picker${props.className !== undefined ? ` ${props.className}` : ""}`}
    >
      <button
        type="button"
        className="ctl-picker-button"
        data-testid={props.testId}
        aria-label={props.ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={props.disabled}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        <span className="ctl-picker-label">{selected?.label ?? props.value}</span>
        <span className="ctl-picker-chevron" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <ul className="ctl-picker-list" role="listbox" aria-label={props.ariaLabel}>
          {props.options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === props.value}
                className={
                  option.value === props.value
                    ? "ctl-picker-option ctl-picker-option-selected"
                    : "ctl-picker-option"
                }
                disabled={option.disabled}
                onClick={() => {
                  setOpen(false);
                  if (option.value !== props.value) props.onChange(option.value);
                }}
              >
                <span className="ctl-picker-check" aria-hidden="true">
                  {option.value === props.value ? "✓" : ""}
                </span>
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
