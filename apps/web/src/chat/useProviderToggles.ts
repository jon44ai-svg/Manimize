import { useCallback, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { ProviderToggleController } from "./providerVisibility";
import {
  withDecisionProviderEnabled,
  withProviderEnabled,
  type ToggleTransition,
} from "./providerToggleTransitions";
import type { SettingsView } from "./types";

/**
 * Enable/disable callbacks for useSettings: apply the pure transition to the
 * latest settings (via ref, so the guard's refusal message is synchronous)
 * and only commit state when the toggle was allowed.
 */
export function useProviderToggles(
  settingsRef: RefObject<SettingsView>,
  setSettings: Dispatch<SetStateAction<SettingsView>>,
): ProviderToggleController {
  const apply = useCallback(
    (transition: (prev: SettingsView) => ToggleTransition): string | null => {
      const outcome = transition(settingsRef.current);
      if (outcome.message === null) setSettings(outcome.settings);
      return outcome.message;
    },
    [settingsRef, setSettings],
  );
  const setProviderEnabled = useCallback(
    (id: string, enabled: boolean) => apply((prev) => withProviderEnabled(prev, id, enabled)),
    [apply],
  );
  const setDecisionProviderEnabled = useCallback(
    (id: string, enabled: boolean) =>
      apply((prev) => withDecisionProviderEnabled(prev, id, enabled)),
    [apply],
  );
  return { setProviderEnabled, setDecisionProviderEnabled };
}
