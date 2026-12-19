import type { ReactNode } from "react";

/** Labelled panel field; the control inside keeps a >=44px target. */
export function ExportField(props: { readonly label: string; readonly children: ReactNode }) {
  return (
    <label className="export-field">
      <span>{props.label}</span>
      {props.children}
    </label>
  );
}
