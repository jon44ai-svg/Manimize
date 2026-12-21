export interface FirstRunHintProps {
  readonly providerName: string;
  readonly needsKey: boolean;
  readonly needsModel: boolean;
  onOpenSettings(): void;
}

/**
 * First-run empty state (wave4 stream A, user-flow mapping): when the
 * selected provider cannot generate yet, say the one next action and
 * offer it as a button, instead of example chips that only fail.
 * Rendered by ChatPanel only while the conversation is still empty.
 */
export function FirstRunHint(props: FirstRunHintProps) {
  const message = props.needsKey
    ? `Add your ${props.providerName} API key to generate your first scene. ` +
      "The key stays on this device, and a model is preselected for you."
    : `Pick a model for ${props.providerName} to generate your first scene.`;
  return (
    <div className="first-run-hint" data-testid="first-run-hint">
      <p>{message}</p>
      <button type="button" data-testid="first-run-open-settings" onClick={props.onOpenSettings}>
        Open Settings
      </button>
    </div>
  );
}
