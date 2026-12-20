import { CUSTOM_USER_PROMPT_LIMITS, STORAGE_KEYS } from "@manimize/llm";
import { defaultLocalBackend } from "./backends.js";
import { booleanField, isRecord, parseJson, stringField } from "./guards.js";
import { parseDecisionProviderConfig, parseProviderConfig } from "./fields.js";
import type { AppSettings, StorageLike } from "./types.js";

/**
 * Settings persist in localStorage under the contract's STORAGE_KEYS:
 * providers (+ selection) and the decision provider (+ enabled flag) are
 * separate records. Corrupt or partially-invalid data degrades to defaults
 * for that record instead of throwing — settings must never brick the app.
 * Key material is never part of settings (see keys.ts).
 */

export const DEFAULT_SETTINGS: AppSettings = {
  customUserPrompt: "",
  providers: [],
  selectedProviderId: null,
  decisionProvider: null,
  decisionEnabled: false,
};

export function loadSettings(backend: StorageLike = defaultLocalBackend()): AppSettings {
  const providersRecord = parseJson(backend.getItem(STORAGE_KEYS.providers));
  const decisionRecord = parseJson(backend.getItem(STORAGE_KEYS.decisionProvider));

  let providers = DEFAULT_SETTINGS.providers;
  let selectedProviderId: string | null = null;
  if (isRecord(providersRecord)) {
    const rawProviders = providersRecord["providers"];
    if (Array.isArray(rawProviders)) {
      const valid = [];
      for (const entry of rawProviders) {
        const parsed = parseProviderConfig(entry);
        if (parsed !== null) valid.push(parsed);
      }
      providers = valid;
    }
    selectedProviderId = stringField(providersRecord, "selectedProviderId");
  }
  // A selection pointing at a provider that no longer exists is dropped.
  if (selectedProviderId !== null && !providers.some((p) => p.id === selectedProviderId)) {
    selectedProviderId = null;
  }

  let decisionProvider = DEFAULT_SETTINGS.decisionProvider;
  let decisionEnabled = DEFAULT_SETTINGS.decisionEnabled;
  if (isRecord(decisionRecord)) {
    decisionProvider = parseDecisionProviderConfig(decisionRecord["decisionProvider"]);
    decisionEnabled = booleanField(decisionRecord, "decisionEnabled") ?? false;
  }

  const customRecord = parseJson(backend.getItem(STORAGE_KEYS.customUserPrompt));
  const customUserPrompt = isRecord(customRecord)
    ? (stringField(customRecord, "customUserPrompt") ?? "").slice(
        0,
        CUSTOM_USER_PROMPT_LIMITS.maxChars,
      )
    : "";
  return { customUserPrompt, providers, selectedProviderId, decisionProvider, decisionEnabled };
}

export function saveSettings(
  settings: AppSettings,
  backend: StorageLike = defaultLocalBackend(),
): void {
  backend.setItem(
    STORAGE_KEYS.providers,
    JSON.stringify({
      providers: settings.providers,
      selectedProviderId: settings.selectedProviderId,
    }),
  );
  backend.setItem(
    STORAGE_KEYS.customUserPrompt,
    JSON.stringify({
      customUserPrompt: settings.customUserPrompt.slice(0, CUSTOM_USER_PROMPT_LIMITS.maxChars),
    }),
  );
  backend.setItem(
    STORAGE_KEYS.decisionProvider,
    JSON.stringify({
      decisionProvider: settings.decisionProvider,
      decisionEnabled: settings.decisionEnabled,
    }),
  );
}
