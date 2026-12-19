import { useCallback, useEffect, useRef, useState } from "react";
import { loadSettings, saveSettings } from "../storage/index";
import {
  OPENROUTER_DECISION_PRESET_ID,
  SETTINGS_SAVE_DEBOUNCE_MS,
  mockModeFromSearch,
} from "./config";
import {
  withEditedDecisionProvider,
  withEditedProvider,
  withModel,
  withSelectedDecisionPreset,
  initialSettings,
  withOpenRouterDecision,
  withSelectedProvider,
} from "./settingsTransitions";
import { useKeyDrafts } from "./useKeyDrafts";
import { useModelList } from "./useModelList";
import { toAppSettings, toSettingsView } from "./settingsMapping";
import type { SettingsPanelController } from "./settings-ui/controllerExtension";
import type { SettingsView } from "./types";

/**
 * Provider/decision settings state. Assumed sibling shapes (coordinator
 * adapts if they drift): PROVIDER_PRESETS: readonly ProviderConfig[],
 * DECISION_PRESETS: readonly DecisionProviderConfig[];
 * loadSettings(): SettingsView | null (maybe wrapped in { settings }),
 * sync or Promise; saveSettings(settings): void | Promise<void>.
 * Mock settings are never persisted over the user's real settings.
 */

export function useSettings(): SettingsPanelController {
  const [mock] = useState(() =>
    typeof window === "undefined" ? null : mockModeFromSearch(window.location.search),
  );
  const [settings, setSettings] = useState<SettingsView>(() => initialSettings(mock));
  const hydratedRef = useRef(mock !== null);
  const knownProvidersRef = useRef<readonly SettingsView["provider"][]>([]);
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  });
  const getSettings = useCallback(() => settingsRef.current, []);
  const keys = useKeyDrafts(getSettings);
  const modelList = useModelList(
    useCallback(() => settingsRef.current.provider, []),
    keys.resolveApiKey,
  );
  const { loadSavedKeys } = keys;

  useEffect(() => {
    if (mock !== null) return;
    let cancelled = false;
    void (async () => {
      try {
        const app = loadSettings();
        knownProvidersRef.current = app.providers;
        const loaded = toSettingsView(app);
        if (!cancelled && loaded !== null) setSettings(loaded);
        if (!cancelled) await loadSavedKeys(loaded ?? settingsRef.current);
      } catch {
        if (!cancelled) await loadSavedKeys(settingsRef.current);
      } finally {
        hydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mock, loadSavedKeys]);

  useEffect(() => {
    if (mock !== null || !hydratedRef.current) return;
    const timer = window.setTimeout(() => {
      saveSettings(toAppSettings(settings, knownProvidersRef.current));
    }, SETTINGS_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [settings, mock]);

  const selectProvider = useCallback(
    (id: string) => {
      keys.onProviderSelected(id);
      modelList.resetModels();
      setSettings((prev) => withSelectedProvider(prev, id));
    },
    [keys, modelList],
  );

  const selectDecisionPreset = useCallback(
    (id: string) => {
      keys.onDecisionSelected(id);
      setSettings((prev) => withSelectedDecisionPreset(prev, id));
    },
    [keys],
  );

  const setRememberKey = useCallback(
    (remember: boolean) => {
      setSettings((prev) => ({ ...prev, rememberKey: remember }));
      keys.rewriteRemember(remember);
    },
    [keys],
  );

  return {
    settings,
    isMock: mock !== null,
    keyDraft: keys.keyDraft,
    decisionKeyDraft: keys.decisionKeyDraft,
    hasSavedKey: keys.hasSavedKey,
    hasSavedDecisionKey: keys.hasSavedDecisionKey,
    models: modelList.models,
    modelListError: modelList.modelListError,
    fetchingModels: modelList.fetchingModels,
    selectProvider,
    editProvider: (patch) => setSettings((prev) => withEditedProvider(prev, patch)),
    setModel: (model) => setSettings((prev) => withModel(prev, model)),
    setKeyDraft: keys.setKeyDraft,
    clearKey: keys.clearKey,
    setRememberKey,
    setDecisionEnabled: (enabled) => setSettings((prev) => ({ ...prev, decisionEnabled: enabled })),
    selectDecisionPreset,
    editDecisionProvider: (patch) => setSettings((prev) => withEditedDecisionProvider(prev, patch)),
    setDecisionModel: (model) =>
      setSettings((prev) => ({
        ...prev,
        decisionProvider: { ...prev.decisionProvider, model },
      })),
    setDecisionKeyDraft: keys.setDecisionKeyDraft,
    clearDecisionKey: keys.clearDecisionKey,
    fetchModels: modelList.fetchModels,
    applyImportedSettings: (provider, decisionProvider) => {
      keys.onProviderSelected(provider.id);
      setSettings((prev) => ({
        ...prev,
        provider,
        decisionProvider: decisionProvider ?? prev.decisionProvider,
      }));
    },
    useOpenRouterKey: () => {
      const copied = keys.copyChatKeyToDecision(OPENROUTER_DECISION_PRESET_ID);
      if (copied) setSettings((prev) => withOpenRouterDecision(prev));
      return copied;
    },
    resolveApiKey: keys.resolveApiKey,
    resolveDecisionApiKey: keys.resolveDecisionApiKey,
  };
}
