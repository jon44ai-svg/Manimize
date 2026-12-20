import {
  AUTH_STYLES,
  PROTOCOLS,
  STRUCTURED_MODES,
  type AuthStyle,
  type Protocol,
  type ProviderConfig,
  type StructuredMode,
} from "../types.js";

/**
 * Verified preset registry (sources + caveats in docs/PROVIDERS.md, checked
 * 2026-12-19). Presets are only prefilled ProviderConfig values: base URL,
 * protocol, auth and the strongest structured mode the provider documents.
 * Model is left empty on purpose — model ids churn; the UI lists models or
 * the user types one. Support can still vary per model; the client walks
 * the degradation ladder on a 400/422 and remembers what worked, so the
 * strongest documented mode is the right default even for aggregators
 * like OpenRouter whose structured support is per-model.
 */

interface PresetSeed {
  readonly id: string;
  readonly name: string;
  readonly protocol: Protocol;
  readonly baseUrl: string;
  readonly authStyle: AuthStyle;
  readonly requiresKey: boolean;
  readonly structuredOutput: StructuredMode;
}

function preset(seed: PresetSeed): ProviderConfig {
  return {
    id: seed.id,
    name: seed.name,
    protocol: seed.protocol,
    baseUrl: seed.baseUrl,
    authStyle: seed.authStyle,
    requiresKey: seed.requiresKey,
    model: "",
    capabilities: {
      streaming: true,
      structuredOutput: seed.structuredOutput,
      modelList: true,
      usage: true,
    },
    extraHeaders: {},
  };
}

/** Hosted OpenAI-chat-compatible endpoint, bearer key, json-schema default. */
function chatPreset(
  id: string,
  name: string,
  baseUrl: string,
  structuredOutput: StructuredMode = STRUCTURED_MODES.jsonSchema,
): ProviderConfig {
  return preset({
    id,
    name,
    protocol: PROTOCOLS.openAiChat,
    baseUrl,
    authStyle: AUTH_STYLES.bearer,
    requiresKey: true,
    structuredOutput,
  });
}

/** Local server: no key by default; structured support is model-bound, so
 * start prompt-only and let the user raise it per model. */
function localPreset(id: string, name: string, baseUrl: string): ProviderConfig {
  return preset({
    id,
    name,
    protocol: PROTOCOLS.openAiChat,
    baseUrl,
    authStyle: AUTH_STYLES.none,
    requiresKey: false,
    structuredOutput: STRUCTURED_MODES.promptOnly,
  });
}

export const PROVIDER_PRESETS: readonly ProviderConfig[] = [
  chatPreset("openai", "OpenAI", "https://api.openai.com/v1"),
  preset({
    id: "openai-responses",
    name: "OpenAI (Responses API)",
    protocol: PROTOCOLS.openAiResponses,
    baseUrl: "https://api.openai.com/v1",
    authStyle: AUTH_STYLES.bearer,
    requiresKey: true,
    structuredOutput: STRUCTURED_MODES.jsonSchema,
  }),
  preset({
    id: "anthropic",
    name: "Anthropic",
    protocol: PROTOCOLS.anthropicMessages,
    baseUrl: "https://api.anthropic.com/v1",
    authStyle: AUTH_STYLES.xApiKey,
    requiresKey: true,
    structuredOutput: STRUCTURED_MODES.toolUse,
  }),
  chatPreset("openrouter", "OpenRouter", "https://openrouter.ai/api/v1"),
  chatPreset(
    "google-gemini",
    "Google Gemini (OpenAI-compatible)",
    "https://generativelanguage.googleapis.com/v1beta/openai",
  ),
  // DeepSeek documents base_url without /v1 and json_object only on chat.
  chatPreset("deepseek", "DeepSeek", "https://api.deepseek.com", STRUCTURED_MODES.jsonObject),
  chatPreset("groq", "Groq", "https://api.groq.com/openai/v1"),
  // Fireworks direct (docs.fireworks.ai/nexus/apis-and-sdks): OpenAI
  // Chat Completions at /inference/v1, model ids accounts/fireworks/models/<slug>.
  chatPreset("fireworks", "Fireworks AI", "https://api.fireworks.ai/inference/v1"),
  chatPreset("together", "Together AI", "https://api.together.ai/v1"),
  chatPreset("xai", "xAI", "https://api.x.ai/v1"),
  chatPreset("mistral", "Mistral AI", "https://api.mistral.ai/v1"),
  localPreset("ollama", "Ollama (local)", "http://localhost:11434/v1"),
  localPreset("lm-studio", "LM Studio (local)", "http://localhost:1234/v1"),
];

export function presetById(id: string): ProviderConfig | null {
  for (const candidate of PROVIDER_PRESETS) {
    if (candidate.id === id) return candidate;
  }
  return null;
}
