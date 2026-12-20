import { keyStateLabel } from "../providerVisibility";
import type { SettingsPanelControllerInput } from "./controllerExtension";
import { decisionModeExplanation, decisionModeLabel } from "./decisionState";

/** One-tap OpenRouter key reuse offer (shown when chat runs on OpenRouter). */
export function OpenRouterKeyReuse({ onUse }: { onUse(): void }) {
  return (
    <div className="settings-reuse-key">
      <button type="button" data-testid="decision-use-openrouter-key" onClick={onUse}>
        Use my OpenRouter key for decisions (Jev)
      </button>
      <span>
        Chat already runs on OpenRouter — the same key works for OpenRouter System One (Jev), no
        second key needed.
      </span>
    </div>
  );
}

/** Name/path, collapsed so the card leads with state, preset and key. */
export function DecisionAdvancedFields({
  controller,
}: {
  readonly controller: SettingsPanelControllerInput;
}) {
  return (
    <details className="settings-advanced">
      <summary>Advanced decision fields</summary>
      <label className="settings-field">
        <span>Name</span>
        <input
          data-testid="decision-name"
          value={controller.settings.decisionProvider.name}
          disabled={!controller.settings.decisionEnabled}
          onChange={(event) => controller.editDecisionProvider({ name: event.target.value })}
        />
      </label>
      <label className="settings-field">
        <span>Path</span>
        <input
          data-testid="decision-path"
          value={controller.settings.decisionProvider.path}
          disabled={!controller.settings.decisionEnabled}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => controller.editDecisionProvider({ path: event.target.value })}
        />
      </label>
    </details>
  );
}

/** Plain-language current decision mode, stated before any fields. */
export function DecisionStateBanner({
  controller,
}: {
  readonly controller: SettingsPanelControllerInput;
}) {
  return (
    <p
      className={
        controller.settings.decisionEnabled
          ? "settings-decision-state settings-decision-on"
          : "settings-decision-state"
      }
      data-testid="decision-state"
    >
      <strong>{decisionModeLabel(controller.settings)}</strong>
      <span> {decisionModeExplanation(controller.settings)}</span>{" "}
      <span className="settings-key-state">
        {controller.settings.decisionProvider.name} ·{" "}
        {keyStateLabel(
          controller.settings.decisionProvider.requiresKey,
          controller.hasSavedDecisionKey || controller.decisionKeyDraft.length > 0,
        )}
      </span>
    </p>
  );
}
