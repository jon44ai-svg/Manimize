import type { SettingsController } from "../controllerTypes";
import type { ProviderToggleController } from "../providerVisibility";

/**
 * Full settings-panel controller: base settings + provider toggles +
 * OpenRouter key reuse. All required — the old optional seam let the
 * panels render a false "Provider toggles are unavailable." banner
 * when a caller passed the narrower type (2026-12-20). useSettings
 * provides every member; ChatSession.settings is widened to match.
 */
export interface SettingsPanelController extends SettingsController, ProviderToggleController {
  /**
   * Enable the OpenRouter System One (Jev) decision preset and copy the
   * current chat key into the decision key vault slot. The key value is
   * never rendered or logged. Returns false when no chat key is available.
   */
  useOpenRouterKey(): boolean;
  /** Edit the global custom user prompt/customization (prompt layer 2). */
  setCustomUserPrompt(prompt: string): void;
}

export type SettingsPanelControllerInput = SettingsPanelController;
