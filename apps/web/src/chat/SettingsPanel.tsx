import { AccountPanel } from "../account/AccountPanel";
import { CustomPromptSettings } from "../artifact-ui/CustomPromptSettings";
import { DecisionFields } from "./DecisionFields";
import { ProviderFields } from "./ProviderFields";
import { UpdateCheck } from "./UpdateCheck";
import type { SettingsPanelControllerInput } from "./settings-ui/controllerExtension";
import { VoiceSettings } from "./settings-ui/VoiceSettings";
import { decisionModeLabel } from "./settings-ui/decisionState";
import "./settings.css";

export interface SettingsPanelProps {
  readonly controller: SettingsPanelControllerInput;
  readonly platformLabel: string;
}

/**
 * Settings: a plain-language summary strip first (chat provider + decision
 * mode, so neither is below the fold), then grouped provider cards.
 */
export function SettingsPanel({ controller, platformLabel }: SettingsPanelProps) {
  const { provider } = controller.settings;
  const modelLabel = provider.model.trim().length > 0 ? provider.model : "no model chosen";
  return (
    <section className="settings-panel" aria-label="Settings">
      <div className="settings-panel-head">
        <h2>Settings</h2>
        {controller.isMock && <span className="settings-mock-badge">Mock mode</span>}
        <span className="settings-platform">{platformLabel}</span>
      </div>
      <div className="settings-summary" data-testid="settings-summary">
        <p>
          <strong>Chat:</strong>{" "}
          {controller.hydrated ? `${provider.name} · ${modelLabel}` : "Loading saved settings…"}
        </p>
        <p>
          <strong>Decisions:</strong> {decisionModeLabel(controller.settings)}
        </p>
      </div>
      <ProviderFields controller={controller} />
      <DecisionFields controller={controller} />
      <CustomPromptSettings
        prompt={controller.settings.customUserPrompt}
        onPromptChange={controller.setCustomUserPrompt}
      />
      <VoiceSettings />
      <AccountPanel />
      <UpdateCheck />
    </section>
  );
}
