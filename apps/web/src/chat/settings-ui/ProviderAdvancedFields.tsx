import type { ProviderConfig } from "@manimize/llm";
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
      <label className="settings-field">
        <span>API protocol</span>
        <select
          data-testid="provider-protocol"
          value={controller.settings.provider.protocol}
          onChange={(event) =>
            controller.editProvider({ protocol: protocolValue(event.target.value) })
          }
        >
          {PROTOCOL_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="settings-field">
        <span>Authentication</span>
        <select
          data-testid="provider-auth-style"
          value={controller.settings.provider.authStyle}
          onChange={(event) =>
            controller.editProvider({ authStyle: authStyleValue(event.target.value) })
          }
        >
          {AUTH_STYLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </details>
  );
}
