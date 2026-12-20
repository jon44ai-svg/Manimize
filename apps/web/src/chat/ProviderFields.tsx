import { platformFetch } from "../platform/index";
import { ModelFields } from "./ModelFields";
import {
  chatProviderRows,
  keyStateLabel,
  type ProviderToggleController,
} from "./providerVisibility";
import { ProviderToggleList } from "./ProviderToggleList";
import { ProviderAdvancedFields } from "./settings-ui/ProviderAdvancedFields";
import { connectionTestSignal, testChatConnection } from "./settings-ui/connectionTests";
import type { SettingsPanelControllerInput } from "./settings-ui/controllerExtension";
import { KeyField } from "./settings-ui/KeyField";
import { TestAction } from "./settings-ui/TestAction";

export interface ProviderFieldsProps {
  readonly controller: SettingsPanelControllerInput & Partial<ProviderToggleController>;
  /**
   * Reliability warning seam (stream A): when @manimize/llm exports a
   * reliabilityWarning for the selected provider/model, the parent passes
   * it here; undefined/null renders nothing. No import dependency.
   */
  readonly reliabilityWarning?: string | null | undefined;
}

/**
 * Chat provider card: searchable compact provider rows with enable/disable
 * toggles (Open WebUI connections pattern), base URL, model, BYOK key with
 * unambiguous key state, and a test-connection action.
 */
export function ProviderFields({ controller, reliabilityWarning }: ProviderFieldsProps) {
  const { settings } = controller;
  const provider = settings.provider;
  const modelLabel = provider.model.trim().length > 0 ? provider.model : "no model chosen yet";
  const hasKey = controller.hasSavedKey || controller.keyDraft.length > 0;
  const keyState = keyStateLabel(provider.requiresKey, hasKey);
  return (
    <fieldset className="settings-group settings-card" data-testid="provider-settings">
      <legend>Chat provider</legend>
      <p className="settings-card-summary">
        {provider.name} · <span className="settings-model-id">{modelLabel}</span> · {keyState}
      </p>
      {reliabilityWarning !== undefined && reliabilityWarning !== null && (
        <p className="settings-reliability-warning" role="alert">
          {reliabilityWarning}
        </p>
      )}
      <ProviderToggleList
        rows={chatProviderRows(settings)}
        testId="provider-select"
        searchLabel="Search providers"
        selectedKeyState={keyState}
        selectionDisabled={false}
        onSelect={controller.selectProvider}
        onToggle={(id, enabled) =>
          controller.setProviderEnabled?.(id, enabled) ?? "Provider toggles are unavailable."
        }
      />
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
        label={`API key (bring your own) · ${keyState}`}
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
