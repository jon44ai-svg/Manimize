import { useEffect } from "react";
import "./controls.css";

interface ConfirmDialogProps {
  readonly message: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly testId?: string;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [props]);

  return (
    <div className="ctl-confirm-overlay" onClick={props.onCancel}>
      <div
        className="ctl-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-label={props.message}
        data-testid={props.testId}
        onClick={(event) => event.stopPropagation()}
      >
        <p className="ctl-confirm-message">{props.message}</p>
        <div className="ctl-confirm-actions">
          <button type="button" className="ctl-confirm-cancel" onClick={props.onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="ctl-confirm-ok"
            data-testid={props.testId !== undefined ? `${props.testId}-ok` : undefined}
            onClick={props.onConfirm}
          >
            {props.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
