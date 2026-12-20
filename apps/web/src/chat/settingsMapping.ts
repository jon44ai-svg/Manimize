import type { AppSettings } from "../storage/index";
import { chatProviderIds, decisionProviderIds, normalizeDisabledIds } from "./providerVisibility";
import { initialSettings } from "./settingsTransitions";
import type { SettingsView } from "./types";

/**
 * Map storage AppSettings (provider list) to the UI SettingsView.
 *
 * Disabled-provider ids persist in their own localStorage record because
 * storage/AppSettings (not owned by this stream) has no field for them and
 * saveSettings drops unknown fields. The record is additive and
 * backward-compatible: absent/corrupt means all providers enabled, exactly
 * the pre-toggle behavior. Coordinator may later fold it into AppSettings.
 */
const DISABLED_PROVIDERS_STORAGE_KEY = "manimize.disabledProviders.v1";

export interface DisabledProvidersRecord {
  readonly chat: readonly string[];
  readonly decision: readonly string[];
}

const ALL_PROVIDERS_ENABLED: DisabledProvidersRecord = { chat: [], decision: [] };

/** Minimal Web Storage surface; injectable so tests run in Node. */
export interface SettingsStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Parse + normalize the persisted record; never throws, defaults to all-on. */
export function parseDisabledProviders(
  raw: string | null,
  keepChatEnabledId: string | null = null,
  keepDecisionEnabledId: string | null = null,
): DisabledProvidersRecord {
  if (raw === null) return ALL_PROVIDERS_ENABLED;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return ALL_PROVIDERS_ENABLED;
  }
  if (!isRecord(parsed)) return ALL_PROVIDERS_ENABLED;
  return {
    chat: normalizeDisabledIds(parsed["chat"], chatProviderIds(), keepChatEnabledId),
    decision: normalizeDisabledIds(
      parsed["decision"],
      decisionProviderIds(),
      keepDecisionEnabledId,
    ),
  };
}

function defaultBackend(): SettingsStorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadDisabledProviders(
  backend: SettingsStorageLike | null = defaultBackend(),
): DisabledProvidersRecord {
  if (backend === null) return ALL_PROVIDERS_ENABLED;
  try {
    return parseDisabledProviders(backend.getItem(DISABLED_PROVIDERS_STORAGE_KEY));
  } catch {
    return ALL_PROVIDERS_ENABLED;
  }
}

export function saveDisabledProviders(
  record: DisabledProvidersRecord,
  backend: SettingsStorageLike | null = defaultBackend(),
): void {
  if (backend === null) return;
  try {
    backend.setItem(DISABLED_PROVIDERS_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage full/blocked: toggles still apply for this session.
  }
}

export function withDisabledRecord(
  view: SettingsView,
  record: DisabledProvidersRecord,
): SettingsView {
  return {
    ...view,
    disabledProviderIds: record.chat,
    disabledDecisionProviderIds: record.decision,
  };
}

export function disabledRecordOf(view: SettingsView): DisabledProvidersRecord {
  return {
    chat: view.disabledProviderIds ?? [],
    decision: view.disabledDecisionProviderIds ?? [],
  };
}

export function toSettingsView(
  app: AppSettings,
  disabled: DisabledProvidersRecord = ALL_PROVIDERS_ENABLED,
): SettingsView | null {
  const provider =
    app.providers.find((candidate) => candidate.id === app.selectedProviderId) ?? app.providers[0];
  if (provider === undefined) return null;
  const decisionProvider = app.decisionProvider ?? initialSettings(null).decisionProvider;
  return {
    customUserPrompt: app.customUserPrompt,
    provider,
    decisionEnabled: app.decisionEnabled,
    decisionProvider,
    rememberKey: false,
    // The stored selection can never be toggled off underneath the user.
    disabledProviderIds: normalizeDisabledIds(disabled.chat, chatProviderIds(), provider.id),
    disabledDecisionProviderIds: normalizeDisabledIds(
      disabled.decision,
      decisionProviderIds(),
      decisionProvider.id,
    ),
  };
}

export function toAppSettings(
  view: SettingsView,
  known: readonly SettingsView["provider"][],
): AppSettings {
  const providers = known.filter((candidate) => candidate.id !== view.provider.id);
  return {
    customUserPrompt: view.customUserPrompt,
    providers: [...providers, view.provider],
    selectedProviderId: view.provider.id,
    decisionProvider: view.decisionProvider,
    decisionEnabled: view.decisionEnabled,
  };
}
