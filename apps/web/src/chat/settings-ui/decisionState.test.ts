import { describe, expect, it } from "vitest";
import { DECISION_PRESETS, PROVIDER_PRESETS, type ProviderConfig } from "@manimize/llm";
import { withOpenRouterDecision, withSelectedDecisionPreset } from "../settingsTransitions";
import type { SettingsView } from "../types";
import {
  canUseOpenRouterKey,
  decisionModeExplanation,
  decisionModeLabel,
  isOpenRouterChatProvider,
} from "./decisionState";

function provider(id: string): ProviderConfig {
  const preset = PROVIDER_PRESETS.find((candidate) => candidate.id === id);
  if (preset === undefined) throw new Error(`missing preset ${id}`);
  return preset;
}

function settings(patch: Partial<SettingsView>): SettingsView {
  return {
    customUserPrompt: "",
    provider: provider("openai"),
    decisionEnabled: false,
    decisionProvider: DECISION_PRESETS[0] ?? {
      id: "typesafe-jev",
      name: "TypeSafe Jev (direct)",
      baseUrl: "https://api.typesafe.ai",
      path: "/v1/systemone",
      model: "jev-latest",
      requiresKey: true,
    },
    rememberKey: false,
    ...patch,
  };
}

describe("decisionModeLabel", () => {
  it("names the heuristic fallback when no decision model is configured", () => {
    expect(decisionModeLabel(settings({}))).toBe(
      "Heuristic fallback (no decision model configured)",
    );
    expect(decisionModeExplanation(settings({}))).toContain("built-in heuristics");
  });

  it("names the OpenRouter Jev preset and model when enabled", () => {
    const enabled = withOpenRouterDecision(settings({ provider: provider("openrouter") }));
    expect(enabled.decisionEnabled).toBe(true);
    expect(enabled.decisionProvider.id).toBe("openrouter-systemone");
    expect(enabled.decisionProvider.baseUrl).toBe("https://openrouter.ai/api");
    expect(decisionModeLabel(enabled)).toBe(
      "Decision model: OpenRouter System One (Jev) · jev-latest",
    );
  });
});

describe("withOpenRouterDecision / preset application", () => {
  it("keeps the rest of the settings shape untouched (old saves still load)", () => {
    const before = settings({ rememberKey: true });
    const after = withOpenRouterDecision(before);
    expect(after.provider).toBe(before.provider);
    expect(after.rememberKey).toBe(true);
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  });

  it("applies the TypeSafe preset by id", () => {
    const after = withSelectedDecisionPreset(settings({}), "typesafe-jev");
    expect(after.decisionProvider.name).toContain("TypeSafe");
    expect(after.decisionProvider.model).toBe("jev-latest");
  });
});

describe("canUseOpenRouterKey", () => {
  it("offers reuse only when chat runs on OpenRouter", () => {
    expect(canUseOpenRouterKey(settings({ provider: provider("openrouter") }), false)).toBe(true);
    expect(canUseOpenRouterKey(settings({ provider: provider("openai") }), false)).toBe(false);
  });

  it("recognizes a custom provider pointed at the OpenRouter host", () => {
    const custom = { ...provider("openai"), id: "custom", baseUrl: "https://openrouter.ai/api/v1" };
    expect(isOpenRouterChatProvider(custom)).toBe(true);
    expect(isOpenRouterChatProvider({ ...custom, baseUrl: "not a url" })).toBe(false);
  });

  it("stops offering once the decision side is set up with a saved key", () => {
    const enabled = withOpenRouterDecision(settings({ provider: provider("openrouter") }));
    expect(canUseOpenRouterKey(enabled, true)).toBe(false);
    expect(canUseOpenRouterKey(enabled, false)).toBe(true);
  });
});
