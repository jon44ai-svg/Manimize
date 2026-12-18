import { DECISION_PRESETS, type DecisionProviderConfig } from "@manimize/llm";
import { CUSTOM_PROVIDER_ID } from "./config";
import type { SettingsController } from "./controllerTypes";

/**
 * Optional Jev/System-One-compatible decision provider. When off (or when
 * it fails), generation uses deterministic heuristic fallbacks.
 */
export function DecisionFields({ controller }: { readonly controller: SettingsController }) {
  const { settings } = controller;
  const decision = settings.decisionProvider;
  const disabled = !settings.decisionEnabled;
  return (
    <fieldset className="settings-group" data-testid="decision-settings">
      <legend>Decision model (optional)</legend>
      <label className="settings-check">
        <input
          type="checkbox"
          data-testid="decision-enabled"
          checked={settings.decisionEnabled}
          onChange={(event) => controller.setDecisionEnabled(event.target.checked)}
        />
        <span>Use a Jev-compatible decision model for routing &amp; quality checks</span>
      </label>
      <label className="settings-field">
        <span>Decision provider</span>
        <select
          data-testid="decision-preset-select"
          value={decision.id}
          disabled={disabled}
          onChange={(event) => controller.selectDecisionPreset(event.target.value)}
        >
          {DECISION_PRESETS.map((preset: DecisionProviderConfig) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
          <option value={CUSTOM_PROVIDER_ID}>Custom decision provider…</option>
        </select>
      </label>
      <label className="settings-field">
        <span>Name</span>
        <input
          data-testid="decision-name"
          value={decision.name}
          disabled={disabled}
          onChange={(event) => controller.editDecisionProvider({ name: event.target.value })}
        />
      </label>
      <label className="settings-field">
        <span>Base URL</span>
        <input
          data-testid="decision-base-url"
          value={decision.baseUrl}
          disabled={disabled}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => controller.editDecisionProvider({ baseUrl: event.target.value })}
        />
      </label>
      <label className="settings-field">
        <span>Path</span>
        <input
          data-testid="decision-path"
          value={decision.path}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => controller.editDecisionProvider({ path: event.target.value })}
        />
      </label>
      <label className="settings-field">
        <span>Decision model</span>
        <input
          data-testid="decision-model-input"
          value={decision.model}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. jev-latest"
          onChange={(event) => controller.setDecisionModel(event.target.value)}
        />
      </label>
      <label className="settings-field">
        <span>Decision API key{decision.requiresKey ? "" : " (not required)"}</span>
        <input
          type="password"
          data-testid="decision-api-key-input"
          value={controller.decisionKeyDraft}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder={
            controller.hasSavedDecisionKey
              ? "Key saved on this device — type to replace"
              : "Paste decision API key"
          }
          onChange={(event) => controller.setDecisionKeyDraft(event.target.value)}
        />
      </label>
      {controller.hasSavedDecisionKey && (
        <div className="settings-row">
          <button
            type="button"
            data-testid="clear-decision-key"
            onClick={controller.clearDecisionKey}
          >
            Forget decision key
          </button>
        </div>
      )}
      <p className="settings-warning">
        Decision calls send the prompt and scene summary to this endpoint. The same remember-key
        choice above applies. Without a decision model, built-in heuristics make these calls
        locally.
      </p>
    </fieldset>
  );
}
