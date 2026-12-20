import type { ProviderConfig } from "@manimize/llm";
import { OPENROUTER_DEFAULT_MODEL } from "../model-intel/config";
import type { ModelRef } from "../model-intel/types";
import { OPENROUTER_PROVIDER_ID } from "./config";

/**
 * Model to preselect when none is chosen (null = leave empty).
 * Last-used already persists in settings, so this only covers the
 * blocked first run Jo hit (2026-12-20): key set, model empty, fetch
 * timing out. A favorite for this provider wins; otherwise OpenRouter
 * gets the built-in cheap shortlist default. The choice is shown in
 * the header/settings like any other model — never silent — and only
 * applies once per provider (clearing it manually sticks).
 */
export function preselectedModel(input: {
  readonly provider: ProviderConfig;
  readonly hasKey: boolean;
  readonly favorites: readonly ModelRef[];
}): string | null {
  if (input.provider.model.trim().length > 0) return null;
  if (input.provider.requiresKey && !input.hasKey) return null;
  const favorite = input.favorites.find((ref) => ref.providerId === input.provider.id);
  if (favorite !== undefined) return favorite.model;
  if (input.provider.id === OPENROUTER_PROVIDER_ID && OPENROUTER_DEFAULT_MODEL.length > 0) {
    return OPENROUTER_DEFAULT_MODEL;
  }
  return null;
}
