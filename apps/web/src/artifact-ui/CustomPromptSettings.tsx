import "./artifact.css";

/**
 * Settings: the user's standing custom prompt/customization, persisted
 * in app settings on this device. Copy spells out where it sits in
 * the layering: system -> this custom prompt -> artifact prompt ->
 * conversation context.
 */
export interface CustomPromptSettingsProps {
  readonly prompt: string;
  onPromptChange(prompt: string): void;
}

export function CustomPromptSettings({
  prompt,
  onPromptChange: setPrompt,
}: CustomPromptSettingsProps) {
  return (
    <fieldset className="settings-group settings-card" data-testid="custom-prompt-settings">
      <legend>Your custom prompt</legend>
      <div className="custom-prompt">
        <p className="custom-prompt-note">
          Standing instructions applied to every generation, in every conversation. Prompts layer in
          this order: built-in system prompt, then this custom prompt, then the artifact prompt (set
          per artifact), then the conversation context.
        </p>
        <textarea
          className="custom-prompt-textarea"
          data-testid="custom-user-prompt"
          aria-label="Your custom prompt"
          rows={4}
          placeholder="e.g. Prefer SI units, label every axis, keep text minimal."
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <p className="custom-prompt-meta">
          {prompt.length} chars · saved on this device as you type
        </p>
        {prompt.length > 0 && (
          <div className="artifact-actions">
            <button
              type="button"
              data-testid="custom-user-prompt-clear"
              onClick={() => setPrompt("")}
            >
              Clear custom prompt
            </button>
          </div>
        )}
      </div>
    </fieldset>
  );
}
