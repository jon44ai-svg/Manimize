import { DecisionFields } from "./DecisionFields";
import { ProviderFields } from "./ProviderFields";
import type { SettingsController } from "./controllerTypes";

export interface SettingsPanelProps {
  readonly controller: SettingsController;
  readonly platformLabel: string;
}

export function SettingsPanel({ controller, platformLabel }: SettingsPanelProps) {
  return (
    <section className="settings-panel" aria-label="Settings">
      <div className="settings-panel-head">
        <h2>Settings</h2>
        {controller.isMock && <span className="settings-mock-badge">Mock mode</span>}
        <span className="settings-platform">{platformLabel}</span>
      </div>
      <ProviderFields controller={controller} />
      <DecisionFields controller={controller} />
    </section>
  );
}
