import type { SettingsController } from "../controllerTypes";

/**
 * Additive settings-controller extension (stream J). The base
 * SettingsController in controllerTypes.ts is coordinator-owned; this
 * extension is what useSettings actually returns and what the settings
 * panels consume. Panels accept the base type plus an optional extension
 * so index.tsx compiles unchanged until the coordinator widens
 * ChatSession.settings to SettingsPanelController.
 */
export interface SettingsPanelController extends SettingsController {
  /**
   * Enable the OpenRouter System One (Jev) decision preset and copy the
   * current chat key into the decision key vault slot. The key value is
   * never rendered or logged. Returns false when no chat key is available.
   */
  useOpenRouterKey(): boolean;
  /** Edit the global custom user prompt/customization (prompt layer 2). */
  setCustomUserPrompt(prompt: string): void;
}

export type SettingsPanelControllerInput = SettingsController &
  Partial<Pick<SettingsPanelController, "useOpenRouterKey" | "setCustomUserPrompt">>;
