import { PROVIDER_PRESETS, type ProviderConfig } from "@manimize/llm";
import { AUTH_STYLE_OPTIONS, CUSTOM_PROVIDER_ID, PROTOCOL_OPTIONS } from "./config";
import type { SettingsController } from "./controllerTypes";
import { ModelFields } from "./ModelFields";

function protocolValue(value: string): ProviderConfig["protocol"] {
  if (value === "openai-responses" || value === "anthropic-messages") return value;
  return "openai-chat";
}

function authStyleValue(value: string): ProviderConfig["authStyle"] {
  if (value === "bearer" || value === "x-api-key") return value;
  return "none";
}

/** Provider preset/custom fields, model picker, and the BYOK key input. */
export function ProviderFields({ controller }: { readonly controller: SettingsController }) {
  const { settings } = controller;
  const provider = settings.provider;
  return (
    <fieldset className="settings-group">
      <legend>Model provider (bring your own key)</legend>
      <label className="settings-field">
        <span>Provider</span>
        <select
          data-testid="provider-select"
          value={provider.id}
          onChange={(event) => controller.selectProvider(event.target.value)}
        >
          {PROVIDER_PRESETS.map((preset: ProviderConfig) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
          <option value={CUSTOM_PROVIDER_ID}>Custom provider…</option>
        </select>
      </label>
      <label className="settings-field">
        <span>Name</span>
        <input
          data-testid="provider-name"
          value={provider.name}
          onChange={(event) => controller.editProvider({ name: event.target.value })}
        />
      </label>
      <label className="settings-field">
        <span>API protocol</span>
        <select
          data-testid="provider-protocol"
          value={provider.protocol}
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
        <span>Base URL</span>
        <input
          data-testid="provider-base-url"
          value={provider.baseUrl}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => controller.editProvider({ baseUrl: event.target.value })}
        />
      </label>
      <label className="settings-field">
        <span>Authentication</span>
        <select
          data-testid="provider-auth-style"
          value={provider.authStyle}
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
      <ModelFields controller={controller} />
      <label className="settings-field">
        <span>API key{provider.requiresKey ? "" : " (not required for this provider)"}</span>
        <input
          type="password"
          data-testid="api-key-input"
          value={controller.keyDraft}
          autoComplete="off"
          spellCheck={false}
          placeholder={
            controller.hasSavedKey ? "Key saved on this device — type to replace" : "Paste API key"
          }
          onChange={(event) => controller.setKeyDraft(event.target.value)}
        />
      </label>
      <div className="settings-row">
        <label className="settings-check">
          <input
            type="checkbox"
            data-testid="remember-key"
            checked={settings.rememberKey}
            onChange={(event) => controller.setRememberKey(event.target.checked)}
          />
          <span>Remember key on this device</span>
        </label>
        {controller.hasSavedKey && (
          <button type="button" data-testid="clear-key" onClick={controller.clearKey}>
            Forget key
          </button>
        )}
      </div>
      <p className="settings-warning">
        Your key is sent only to the provider above, directly from this device. Remembered keys are
        stored on this device only (browser storage, or the OS keychain in the desktop app) — never
        synced, never included in project exports. Anyone with access to this browser profile or
        device could extract a remembered key; leave “remember” off on shared devices.
      </p>
    </fieldset>
  );
}
