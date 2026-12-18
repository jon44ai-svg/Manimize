import type { DecisionProviderConfig } from "../types.js";

/**
 * Verified System-One-compatible decision presets (docs/DECISIONS-API.md).
 * `path` is appended to `baseUrl` by the client, so the OpenRouter preset
 * resolves to https://openrouter.ai/api/v1/systemone. The bare `jev-latest`
 * model id is accepted by both TypeSafe direct and OpenRouter (which maps it
 * onto its `~typesafe/jev-latest` alias).
 */
export const DECISION_PRESETS: readonly DecisionProviderConfig[] = [
  {
    id: "typesafe-jev",
    name: "TypeSafe Jev (direct)",
    baseUrl: "https://api.typesafe.ai",
    path: "/v1/systemone",
    model: "jev-latest",
    requiresKey: true,
  },
  {
    id: "openrouter-systemone",
    name: "OpenRouter System One (Jev)",
    baseUrl: "https://openrouter.ai/api",
    path: "/v1/systemone",
    model: "jev-latest",
    requiresKey: true,
  },
  {
    id: "custom-systemone",
    name: "Custom System One endpoint",
    baseUrl: "http://127.0.0.1:8000",
    path: "/v1/systemone",
    model: "jev-latest",
    requiresKey: false,
  },
];

export function decisionPresetById(id: string): DecisionProviderConfig | null {
  for (const preset of DECISION_PRESETS) {
    if (preset.id === id) return preset;
  }
  return null;
}
