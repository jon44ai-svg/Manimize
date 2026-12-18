import {
  DECISION_PRESETS,
  PROVIDER_PRESETS,
  type DecisionProviderConfig,
  type ProviderConfig,
} from "@manimize/llm";
import {
  CUSTOM_PROVIDER_ID,
  defaultCustomProvider,
  defaultDecisionProvider,
  type MockMode,
} from "./config";
import type { SettingsView } from "./types";

/** Pure settings transitions; the hook owns state, these own the rules. */

export function withSelectedProvider(prev: SettingsView, id: string): SettingsView {
  if (id === CUSTOM_PROVIDER_ID) {
    if (prev.provider.id === CUSTOM_PROVIDER_ID) return prev;
    return {
      ...prev,
      provider: { ...prev.provider, id: CUSTOM_PROVIDER_ID, name: "Custom provider" },
    };
  }
  const preset = PROVIDER_PRESETS.find((candidate: ProviderConfig) => candidate.id === id);
  if (preset === undefined) return prev;
  const provider = preset.model.length > 0 ? preset : { ...preset, model: prev.provider.model };
  return { ...prev, provider };
}

/** Editing identity fields forks the preset into the custom provider. */
export function withEditedProvider(
  prev: SettingsView,
  patch: Partial<ProviderConfig>,
): SettingsView {
  const merged = { ...prev.provider, ...patch, id: CUSTOM_PROVIDER_ID };
  const provider =
    patch.authStyle === undefined ? merged : { ...merged, requiresKey: patch.authStyle !== "none" };
  return { ...prev, provider };
}

export function withModel(prev: SettingsView, model: string): SettingsView {
  return { ...prev, provider: { ...prev.provider, model } };
}

export function withSelectedDecisionPreset(prev: SettingsView, id: string): SettingsView {
  if (id === CUSTOM_PROVIDER_ID) {
    return { ...prev, decisionProvider: { ...prev.decisionProvider, id: CUSTOM_PROVIDER_ID } };
  }
  const preset = DECISION_PRESETS.find((candidate: DecisionProviderConfig) => candidate.id === id);
  return preset === undefined ? prev : { ...prev, decisionProvider: preset };
}

export function withEditedDecisionProvider(
  prev: SettingsView,
  patch: Partial<DecisionProviderConfig>,
): SettingsView {
  return {
    ...prev,
    decisionProvider: { ...prev.decisionProvider, ...patch, id: CUSTOM_PROVIDER_ID },
  };
}

export function initialSettings(mock: MockMode | null): SettingsView {
  if (mock !== null) {
    return {
      provider: mock.provider,
      decisionEnabled: true,
      decisionProvider: mock.decisionProvider,
      rememberKey: false,
    };
  }
  return {
    provider: PROVIDER_PRESETS[0] ?? defaultCustomProvider(),
    decisionEnabled: false,
    decisionProvider: DECISION_PRESETS[0] ?? defaultDecisionProvider(),
    rememberKey: false,
  };
}
