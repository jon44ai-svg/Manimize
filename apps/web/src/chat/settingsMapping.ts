import type { AppSettings } from "../storage/index";
import { initialSettings } from "./settingsTransitions";
import type { SettingsView } from "./types";

/** Map storage AppSettings (provider list) to the UI SettingsView. */
export function toSettingsView(app: AppSettings): SettingsView | null {
  const provider =
    app.providers.find((candidate) => candidate.id === app.selectedProviderId) ?? app.providers[0];
  if (provider === undefined) return null;
  return {
    provider,
    decisionEnabled: app.decisionEnabled,
    decisionProvider: app.decisionProvider ?? initialSettings(null).decisionProvider,
    rememberKey: false,
  };
}

export function toAppSettings(
  view: SettingsView,
  known: readonly SettingsView["provider"][],
): AppSettings {
  const providers = known.filter((candidate) => candidate.id !== view.provider.id);
  return {
    providers: [...providers, view.provider],
    selectedProviderId: view.provider.id,
    decisionProvider: view.decisionProvider,
    decisionEnabled: view.decisionEnabled,
  };
}
