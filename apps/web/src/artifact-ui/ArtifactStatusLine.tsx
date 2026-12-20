/** Inline toast-ish status: every artifact action reports, never silent. */
export interface ArtifactStatus {
  readonly kind: "ok" | "error" | "info";
  readonly message: string;
}

export function ArtifactStatusLine({ status }: { readonly status: ArtifactStatus | null }) {
  if (status === null) return null;
  return (
    <p
      className={`artifact-status artifact-status-${status.kind}`}
      data-testid="artifact-status"
      role={status.kind === "error" ? "alert" : "status"}
    >
      {status.message}
    </p>
  );
}
