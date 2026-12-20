import type { DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import {
  chatProviderIds,
  decisionProviderIds,
  disabledChatIds,
  disabledDecisionIds,
  toggleDisabledId,
} from "./providerVisibility";
import { withSelectedDecisionPreset, withSelectedProvider } from "./settingsTransitions";
import type { SettingsView } from "./types";

/** A toggle transition plus the guard's refusal message (null when applied). */
export interface ToggleTransition {
  readonly settings: SettingsView;
  readonly message: string | null;
}

interface ToggleSpec {
  readonly disabledIds: readonly string[];
  readonly knownIds: readonly string[];
  readonly selectedId: string;
  commit(disabledIds: readonly string[], fallbackId: string | null): SettingsView;
}

/**
 * Enable/disable one provider: disabling the selected one moves selection
 * to the first still-enabled (fallbackId); disabling the last enabled
 * provider is refused with a message and settings stay unchanged.
 */
function applyToggle(
  prev: SettingsView,
  spec: ToggleSpec,
  id: string,
  enabled: boolean,
): ToggleTransition {
  const outcome = toggleDisabledId(spec.disabledIds, spec.knownIds, id, enabled);
  if (outcome.message !== null) return { settings: prev, message: outcome.message };
  const fallbackId =
    !enabled && spec.selectedId === id
      ? (spec.knownIds.find((known) => !outcome.disabledIds.includes(known)) ?? null)
      : null;
  return { settings: spec.commit(outcome.disabledIds, fallbackId), message: null };
}

export function withProviderEnabled(
  prev: SettingsView,
  id: string,
  enabled: boolean,
): ToggleTransition {
  return applyToggle(
    prev,
    {
      disabledIds: disabledChatIds(prev),
      knownIds: chatProviderIds(),
      selectedId: prev.provider.id,
      commit: (disabledProviderIds, fallbackId) => {
        const next = { ...prev, disabledProviderIds };
        return fallbackId === null ? next : withSelectedProvider(next, fallbackId);
      },
    },
    id,
    enabled,
  );
}

/** Decision-provider twin of withProviderEnabled (same last-enabled guard). */
export function withDecisionProviderEnabled(
  prev: SettingsView,
  id: string,
  enabled: boolean,
): ToggleTransition {
  return applyToggle(
    prev,
    {
      disabledIds: disabledDecisionIds(prev),
      knownIds: decisionProviderIds(),
      selectedId: prev.decisionProvider.id,
      commit: (disabledDecisionProviderIds, fallbackId) => {
        const next = { ...prev, disabledDecisionProviderIds };
        return fallbackId === null ? next : withSelectedDecisionPreset(next, fallbackId);
      },
    },
    id,
    enabled,
  );
}

/** Imported providers are re-enabled so the import is never hidden. */
export function withImportedSettings(
  prev: SettingsView,
  provider: ProviderConfig,
  decisionProvider: DecisionProviderConfig | null,
): SettingsView {
  return {
    ...prev,
    provider,
    decisionProvider: decisionProvider ?? prev.decisionProvider,
    disabledProviderIds: disabledChatIds(prev).filter((id) => id !== provider.id),
    disabledDecisionProviderIds: disabledDecisionIds(prev).filter(
      (id) => decisionProvider === null || id !== decisionProvider.id,
    ),
  };
}
