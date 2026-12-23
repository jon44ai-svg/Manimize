import type { ProviderConfig } from "@manimize/llm";
import { Picker } from "../../ui/controls";
import { AUTH_STYLE_OPTIONS, PROTOCOL_OPTIONS } from "../config";
import type { SettingsPanelControllerInput } from "./controllerExtension";

function protocolValue(value: string): ProviderConfig["protocol"] {
  if (value === "openai-responses" || value === "anthropic-messages") return value;
  return "openai-chat";
}

function authStyleValue(value: string): ProviderConfig["authStyle"] {
  if (value === "bearer" || value === "x-api-key") return value;
  return "none";
}

/** Name/protocol/auth, collapsed so the card leads with connection essentials. */
export function ProviderAdvancedFields({
  controller,
}: {
  readonly controller: SettingsPanelControllerInput;
}) {
  return (
    <details className="settings-advanced">
      <summary>Advanced provider fields</summary>
      <label className="settings-field">
        <span>Name</span>
        <input
          data-testid="provider-name"
          value={controller.settings.provider.name}
          onChange={(event) => controller.editProvider({ name: event.target.value })}
        />
      </label>
      <div className="settings-field">
        <span>API protocol</span>
        <Picker
          testId="provider-protocol"
          ariaLabel="API protocol"
          value={controller.settings.provider.protocol}
          options={PROTOCOL_OPTIONS}
          onChange={(value) => controller.editProvider({ protocol: protocolValue(value) })}
        />
      </div>
      <div className="settings-field">
        <span>Authentication</span>
        <Picker
          testId="provider-auth-style"
          ariaLabel="Authentication"
          value={controller.settings.provider.authStyle}
          options={AUTH_STYLE_OPTIONS}
          onChange={(value) => controller.editProvider({ authStyle: authStyleValue(value) })}
        />
      </div>
    </details>
  );
}
