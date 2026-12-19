import type { ProviderConfig } from "@manimize/llm";
import { OPENROUTER_DECISION_PRESET_ID, OPENROUTER_HOST, OPENROUTER_PROVIDER_ID } from "../config";
import type { SettingsView } from "../types";

/**
 * Plain-language decision-model state for settings + inspector.
 * Jo's 2026-12-19 video: every decision point read "heuristic fallback
 * (unconfigured)" and the shipped OpenRouter Jev preset was undiscoverable,
 * so the state is now named up front, in words.
 */

/** True when the chat provider is OpenRouter (preset id or its host). */
export function isOpenRouterChatProvider(provider: ProviderConfig): boolean {
  if (provider.id === OPENROUTER_PROVIDER_ID) return true;
  try {
    return new URL(provider.baseUrl).hostname === OPENROUTER_HOST;
  } catch {
    return false;
  }
}

/** e.g. "Decision model: OpenRouter System One (Jev) · jev-latest". */
export function decisionModeLabel(settings: SettingsView): string {
  if (!settings.decisionEnabled) {
    return "Heuristic fallback (no decision model configured)";
  }
  const decision = settings.decisionProvider;
  const model = decision.model.trim().length > 0 ? decision.model : "no model chosen";
  return `Decision model: ${decision.name} · ${model}`;
}

/** One line on what the current mode means for generation. */
export function decisionModeExplanation(settings: SettingsView): string {
  if (!settings.decisionEnabled) {
    return "Routing, template ranking, repair and quality checks use built-in heuristics on this device. Enable a Jev-compatible decision model below to make those calls probabilistically.";
  }
  return "Routing, template ranking, repair and quality checks ask this decision model; if a call fails, the built-in heuristic for that point takes over.";
}

/**
 * Whether to offer the one-tap "Use my OpenRouter key" action: chat runs on
 * OpenRouter and the decision side is not already set up with a saved key
 * on the OpenRouter System One preset.
 */
export function canUseOpenRouterKey(settings: SettingsView, hasSavedDecisionKey: boolean): boolean {
  if (!isOpenRouterChatProvider(settings.provider)) return false;
  const alreadySetUp =
    settings.decisionEnabled &&
    settings.decisionProvider.id === OPENROUTER_DECISION_PRESET_ID &&
    hasSavedDecisionKey;
  return !alreadySetUp;
}
