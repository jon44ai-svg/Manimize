import {
  DECISION_PRESETS,
  PROVIDER_PRESETS,
  type DecisionProviderConfig,
  type ProviderConfig,
} from "@manimize/llm";
import {
  CUSTOM_PROVIDER_ID,
  OPENROUTER_DECISION_PRESET_ID,
  defaultCustomProvider,
  defaultDecisionProvider,
  type MockMode,
} from "./config";
import { disabledChatIds, disabledDecisionIds } from "./providerVisibility";
import type { SettingsView } from "./types";

/** Pure settings transitions; the hook owns state, these own the rules. */

export function withSelectedProvider(prev: SettingsView, id: string): SettingsView {
  if (disabledChatIds(prev).includes(id)) return prev;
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
  // Actively configuring the custom provider re-enables it if toggled off.
  const disabledProviderIds = disabledChatIds(prev).filter((id) => id !== CUSTOM_PROVIDER_ID);
  return { ...prev, provider, disabledProviderIds };
}

export function withModel(prev: SettingsView, model: string): SettingsView {
  return { ...prev, provider: { ...prev.provider, model } };
}

export function withSelectedDecisionPreset(prev: SettingsView, id: string): SettingsView {
  if (disabledDecisionIds(prev).includes(id)) return prev;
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
  const disabledDecisionProviderIds = disabledDecisionIds(prev).filter(
    (id) => id !== CUSTOM_PROVIDER_ID,
  );
  return {
    ...prev,
    decisionProvider: { ...prev.decisionProvider, ...patch, id: CUSTOM_PROVIDER_ID },
    disabledDecisionProviderIds,
  };
}

export function initialSettings(mock: MockMode | null): SettingsView {
  return {
    customUserPrompt: "",
    provider: mock?.provider ?? PROVIDER_PRESETS[0] ?? defaultCustomProvider(),
    decisionEnabled: mock !== null,
    decisionProvider: mock?.decisionProvider ?? DECISION_PRESETS[0] ?? defaultDecisionProvider(),
    rememberKey: false,
    disabledProviderIds: [],
    disabledDecisionProviderIds: [],
  };
}

/**
 * One-tap OpenRouter decision setup: select the System One (Jev) preset,
 * re-enabling it if toggled off. Key copying is the key-draft hook's job.
 */
export function withOpenRouterDecision(prev: SettingsView): SettingsView {
  const preset = DECISION_PRESETS.find(
    (candidate: DecisionProviderConfig) => candidate.id === OPENROUTER_DECISION_PRESET_ID,
  );
  if (preset === undefined) return prev;
  const next = { ...prev, decisionEnabled: true, decisionProvider: preset };
  // Only touch the toggle list when it exists (old saves keep their shape).
  if (prev.disabledDecisionProviderIds === undefined) return next;
  return {
    ...next,
    disabledDecisionProviderIds: prev.disabledDecisionProviderIds.filter((id) => id !== preset.id),
  };
}

/** Edit the global custom user prompt (prompt layer 2). */
export function withCustomUserPrompt(prev: SettingsView, customUserPrompt: string): SettingsView {
  return { ...prev, customUserPrompt };
}
