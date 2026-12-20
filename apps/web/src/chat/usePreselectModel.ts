import { useEffect, useRef } from "react";
import { loadFavorites } from "../model-intel/favorites";
import { preselectedModel } from "./preselectModel";
import { withModel } from "./settingsTransitions";
import type { SettingsView } from "./types";

/**
 * Preselect a model once per provider when a key is set but no model
 * is chosen (favorite first, else the built-in OpenRouter default —
 * see preselectModel.ts). Once per provider: clearing it sticks.
 */
export function usePreselectModel(input: {
  readonly enabled: boolean;
  readonly hasKey: boolean;
  readonly settings: SettingsView;
  updateSettings(transition: (prev: SettingsView) => SettingsView): void;
}): void {
  const preselectedForRef = useRef<ReadonlySet<string>>(new Set());
  const { enabled, hasKey, settings, updateSettings } = input;
  useEffect(() => {
    if (!enabled) return;
    const provider = settings.provider;
    if (preselectedForRef.current.has(provider.id)) return;
    const model = preselectedModel({ provider, hasKey, favorites: loadFavorites() });
    if (model === null) return;
    preselectedForRef.current = new Set([...preselectedForRef.current, provider.id]);
    updateSettings((prev) =>
      prev.provider.id === provider.id && prev.provider.model.trim().length === 0
        ? withModel(prev, model)
        : prev,
    );
  }, [enabled, hasKey, settings.provider, updateSettings]);
}
