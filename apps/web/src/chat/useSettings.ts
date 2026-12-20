import { useCallback, useEffect, useRef, useState } from "react";
import { saveSettings } from "../storage/index";
import {
  OPENROUTER_DECISION_PRESET_ID,
  SETTINGS_SAVE_DEBOUNCE_MS,
  mockModeFromSearch,
} from "./config";
import { usePreselectModel } from "./usePreselectModel";
import type { ProviderToggleController } from "./providerVisibility";
import {
  withCustomUserPrompt,
  withEditedDecisionProvider,
  withEditedProvider,
  withModel,
  withOpenRouterDecision,
  withSelectedDecisionPreset,
  withSelectedProvider,
} from "./settingsTransitions";
import { withImportedSettings } from "./providerToggleTransitions";
import { useProviderToggles } from "./useProviderToggles";
import { useKeyDrafts } from "./useKeyDrafts";
import { useModelList } from "./useModelList";
import { disabledRecordOf, saveDisabledProviders, toAppSettings } from "./settingsMapping";
import { loadInitialSettings } from "./settingsHydration";
import type { SettingsPanelController } from "./settings-ui/controllerExtension";
import type { SettingsView } from "./types";

/** Provider/decision settings; synchronous hydration (settingsHydration.ts),
 * mock never persisted, async key refresh generation-guarded in useKeySlot. */
export function useSettings(): SettingsPanelController & ProviderToggleController {
  const [mock] = useState(() =>
    typeof window === "undefined" ? null : mockModeFromSearch(window.location.search),
  );
  const [initial] = useState(() => loadInitialSettings(mock));
  const [settings, setSettings] = useState<SettingsView>(initial.settings);
  const knownProvidersRef = useRef(initial.knownProviders);
  const settingsRef = useRef(settings);
  // Single source of truth: ref updates synchronously with every commit.
  const commitSettings = useCallback((next: SettingsView) => {
    settingsRef.current = next;
    setSettings(next);
  }, []);
  const updateSettings = useCallback(
    (transition: (prev: SettingsView) => SettingsView) =>
      commitSettings(transition(settingsRef.current)),
    [commitSettings],
  );
  const getSettings = useCallback(() => settingsRef.current, []);
  const keys = useKeyDrafts(getSettings);
  const modelList = useModelList(
    useCallback(() => settingsRef.current.provider, []),
    keys.resolveApiKey,
  );
  const { loadSavedKeys } = keys;

  // Async key refresh (future keychain); sync state is already correct.
  useEffect(() => {
    if (mock !== null) return;
    void loadSavedKeys(settingsRef.current);
  }, [mock, loadSavedKeys]);

  usePreselectModel({
    enabled: mock === null,
    hasKey: keys.hasSavedKey || keys.keyDraft.length > 0,
    settings,
    updateSettings,
  });

  const firstSaveRef = useRef(true);
  useEffect(() => {
    if (mock !== null) return;
    // Never write just-loaded settings back untouched (see hydration).
    if (firstSaveRef.current) {
      firstSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveSettings(toAppSettings(settings, knownProvidersRef.current));
      saveDisabledProviders(disabledRecordOf(settings));
    }, SETTINGS_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [settings, mock]);

  const selectProvider = useCallback(
    (id: string) => {
      keys.onProviderSelected(id);
      const next = withSelectedProvider(settingsRef.current, id);
      commitSettings(next);
      modelList.resetModels(next.provider);
    },
    [keys, modelList, commitSettings],
  );
  const toggles = useProviderToggles(settingsRef, commitSettings);

  return {
    settings,
    ...toggles,
    isMock: mock !== null,
    hydrated: true,
    keyDraft: keys.keyDraft,
    decisionKeyDraft: keys.decisionKeyDraft,
    hasSavedKey: keys.hasSavedKey,
    hasSavedDecisionKey: keys.hasSavedDecisionKey,
    models: modelList.models,
    modelListError: modelList.modelListError,
    fetchingModels: modelList.fetchingModels,
    fetchingModelsSince: modelList.fetchingModelsSince,
    modelListSourceLabel: modelList.modelListSourceLabel,
    selectProvider,
    editProvider: (patch) => updateSettings((prev) => withEditedProvider(prev, patch)),
    setModel: (model) => updateSettings((prev) => withModel(prev, model)),
    setKeyDraft: keys.setKeyDraft,
    clearKey: keys.clearKey,
    setRememberKey: (remember) => {
      updateSettings((prev) => ({ ...prev, rememberKey: remember }));
      keys.rewriteRemember(remember);
    },
    setDecisionEnabled: (enabled) =>
      updateSettings((prev) => ({ ...prev, decisionEnabled: enabled })),
    selectDecisionPreset: (id) => {
      keys.onDecisionSelected(id);
      updateSettings((prev) => withSelectedDecisionPreset(prev, id));
    },
    editDecisionProvider: (patch) =>
      updateSettings((prev) => withEditedDecisionProvider(prev, patch)),
    setCustomUserPrompt: (prompt) =>
      updateSettings((prev) => withCustomUserPrompt(prev, prompt)),
    setDecisionModel: (model) =>
      updateSettings((prev) => ({
        ...prev,
        decisionProvider: { ...prev.decisionProvider, model },
      })),
    setDecisionKeyDraft: keys.setDecisionKeyDraft,
    clearDecisionKey: keys.clearDecisionKey,
    fetchModels: modelList.fetchModels,
    cancelFetchModels: modelList.cancelFetchModels,
    applyImportedSettings: (provider, decisionProvider) => {
      keys.onProviderSelected(provider.id);
      updateSettings((prev) => withImportedSettings(prev, provider, decisionProvider));
      modelList.resetModels(provider);
    },
    useOpenRouterKey: () => {
      const copied = keys.copyChatKeyToDecision(OPENROUTER_DECISION_PRESET_ID);
      if (copied) updateSettings((prev) => withOpenRouterDecision(prev));
      return copied;
    },
    resolveApiKey: keys.resolveApiKey,
    resolveDecisionApiKey: keys.resolveDecisionApiKey,
  };
}
