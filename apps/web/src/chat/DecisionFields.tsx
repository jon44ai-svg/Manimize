import { useState } from "react";
import { DECISION_PRESETS, type DecisionProviderConfig } from "@manimize/llm";
import { platformFetch } from "../platform/index";
import { CUSTOM_PROVIDER_ID } from "./config";
import { decisionTestSignal, testDecisionConnection } from "./settings-ui/connectionTests";
import type { SettingsPanelControllerInput } from "./settings-ui/controllerExtension";
import { canUseOpenRouterKey } from "./settings-ui/decisionState";
import {
  DecisionAdvancedFields,
  DecisionStateBanner,
  OpenRouterKeyReuse,
} from "./settings-ui/DecisionExtras";
import { KeyField } from "./settings-ui/KeyField";
import { TestAction } from "./settings-ui/TestAction";

/**
 * Decision-model card. The current mode is stated in plain language at the
 * top (Jo's video: the shipped OpenRouter Jev preset was undiscoverable and
 * every log entry just said "heuristic fallback"). Presets: TypeSafe Jev
 * direct, OpenRouter System One (Jev), custom. When chat runs on
 * OpenRouter, one tap reuses that key for decisions.
 */
export function DecisionFields({
  controller,
}: {
  readonly controller: SettingsPanelControllerInput;
}) {
  const { settings } = controller;
  const decision = settings.decisionProvider;
  const disabled = !settings.decisionEnabled;
  const [reuseNote, setReuseNote] = useState<string | null>(null);
  const offerOpenRouterKey = canUseOpenRouterKey(settings, controller.hasSavedDecisionKey);

  const useOpenRouterKey = () => {
    const copied = controller.useOpenRouterKey?.() ?? false;
    setReuseNote(
      copied
        ? "Done — your OpenRouter key now also powers the decision model (Jev via OpenRouter). The key itself is not shown or copied anywhere else."
        : "Add your OpenRouter API key in the chat provider card first, then tap this again.",
    );
  };

  return (
    <fieldset className="settings-group settings-card" data-testid="decision-settings">
      <legend>Decision model</legend>
      <DecisionStateBanner controller={controller} />
      {offerOpenRouterKey && <OpenRouterKeyReuse onUse={useOpenRouterKey} />}
      {reuseNote !== null && (
        <p className="settings-test-result settings-test-ok" role="status">
          {reuseNote}
        </p>
      )}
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
          <option value={CUSTOM_PROVIDER_ID}>Custom (edit fields below)…</option>
        </select>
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
      <KeyField
        label={`Decision API key${decision.requiresKey ? "" : " — not required"}`}
        testId="decision-api-key-input"
        value={controller.decisionKeyDraft}
        hasSavedKey={controller.hasSavedDecisionKey}
        savedPlaceholder="Key saved on this device — type to replace"
        emptyPlaceholder="Paste decision API key"
        disabled={disabled}
        onChange={controller.setDecisionKeyDraft}
      />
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
      <TestAction
        testId="decision-test"
        resultTestId="decision-test-result"
        label="Test decision model"
        busyLabel="Asking sample question…"
        run={() =>
          testDecisionConnection({
            provider: controller.settings.decisionProvider,
            apiKey: controller.resolveDecisionApiKey(),
            fetchFn: platformFetch,
            signal: decisionTestSignal(),
          })
        }
      />
      <DecisionAdvancedFields controller={controller} />
      <p className="settings-warning">
        Decision calls send the prompt and scene summary to this endpoint. The same remember-key
        choice above applies. Without a decision model, built-in heuristics make these calls
        locally.
      </p>
    </fieldset>
  );
}
