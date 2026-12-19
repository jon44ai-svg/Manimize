import { PROVIDER_PRESETS, type ProviderConfig } from "@manimize/llm";
import { platformFetch } from "../platform/index";
import { CUSTOM_PROVIDER_ID } from "./config";
import { ModelFields } from "./ModelFields";
import { ProviderAdvancedFields } from "./settings-ui/ProviderAdvancedFields";
import { connectionTestSignal, testChatConnection } from "./settings-ui/connectionTests";
import type { SettingsPanelControllerInput } from "./settings-ui/controllerExtension";
import { KeyField } from "./settings-ui/KeyField";
import { TestAction } from "./settings-ui/TestAction";

/**
 * Chat provider card: preset (incl. OpenRouter), base URL, auth, model,
 * BYOK key, and a test-connection action. Grouped-card pattern after
 * Open WebUI's connection settings (patterns only).
 */
export function ProviderFields({
  controller,
}: {
  readonly controller: SettingsPanelControllerInput;
}) {
  const { settings } = controller;
  const provider = settings.provider;
  const modelLabel = provider.model.trim().length > 0 ? provider.model : "no model chosen yet";
  return (
    <fieldset className="settings-group settings-card" data-testid="provider-settings">
      <legend>Chat provider</legend>
      <p className="settings-card-summary">
        {provider.name} · {modelLabel}
        {controller.hasSavedKey ? " · key saved on this device" : ""}
      </p>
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
      <ModelFields controller={controller} />
      <KeyField
        label={`API key (bring your own)${provider.requiresKey ? "" : " — not required for this provider"}`}
        testId="api-key-input"
        value={controller.keyDraft}
        hasSavedKey={controller.hasSavedKey}
        savedPlaceholder="Key saved on this device — type to replace"
        emptyPlaceholder="Paste API key"
        disabled={false}
        onChange={controller.setKeyDraft}
      />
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
      <TestAction
        testId="settings-test-connection"
        resultTestId="settings-test-result"
        label="Test connection"
        busyLabel="Testing…"
        run={() =>
          testChatConnection({
            provider: controller.settings.provider,
            apiKey: controller.resolveApiKey(),
            fetchFn: platformFetch,
            signal: connectionTestSignal(),
          })
        }
      />
      <ProviderAdvancedFields controller={controller} />
      <p className="settings-warning">
        Your key is sent only to the provider above, directly from this device. Remembered keys are
        stored on this device only (browser storage, or the OS keychain in the desktop app) — never
        synced, never included in project exports. Anyone with access to this browser profile or
        device could extract a remembered key; leave “remember” off on shared devices.
      </p>
    </fieldset>
  );
}
