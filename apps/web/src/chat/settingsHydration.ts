import { loadSettings } from "../storage/index";
import type { MockMode } from "./config";
import { decisionKeyId, hasRememberedKey } from "./keyVault";
import { loadDisabledProviders, toSettingsView, withDisabledRecord } from "./settingsMapping";
import { initialSettings } from "./settingsTransitions";
import type { SettingsView } from "./types";

/**
 * Synchronous settings hydration for first paint. Settings, disabled
 * toggles, and remembered-key state all live in local/session storage,
 * so the configured provider/model/key is known before first render —
 * no false "OpenAI / no model / No key" flash while an async load
 * resolves (the APK state Jo saw, 2026-12-20).
 */
export interface InitialSettings {
  readonly settings: SettingsView;
  readonly knownProviders: readonly SettingsView["provider"][];
}

export function loadInitialSettings(mock: MockMode | null): InitialSettings {
  if (mock !== null) return { settings: initialSettings(mock), knownProviders: [] };
  const disabled = loadDisabledProviders();
  try {
    const app = loadSettings();
    const loaded = toSettingsView(app, disabled);
    if (loaded === null) {
      return {
        settings: withDisabledRecord(initialSettings(null), disabled),
        knownProviders: app.providers,
      };
    }
    const rememberKey =
      hasRememberedKey(loaded.provider.id) ||
      hasRememberedKey(decisionKeyId(loaded.decisionProvider.id));
    return { settings: { ...loaded, rememberKey }, knownProviders: app.providers };
  } catch {
    return {
      settings: withDisabledRecord(initialSettings(null), disabled),
      knownProviders: [],
    };
  }
}
