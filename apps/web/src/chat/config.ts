import type { DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import type { PanelId } from "./types";

/** Chat-page tunables (config, not magic literals in components). */

export const CUSTOM_PROVIDER_ID = "custom";
export const MOCK_MODEL = "mock-1";
export const DEFAULT_MOCK_BASE_URL = "http://127.0.0.1:8799/v1";
export const MOCK_DECISION_PATH = "/v1/systemone";
export const CURRENT_PROJECT_ID = "current";
/** Fallback filename stem when the scene has no usable title. */
export const EXPORT_FILENAME_STEM = "manimize-project";
export const SETTINGS_SAVE_DEBOUNCE_MS = 300;
export const PROJECT_SAVE_DEBOUNCE_MS = 800;
/** localStorage key prefix for per-conversation composer drafts (no keys). */
export const DRAFT_STORAGE_PREFIX = "manimize.draft.";
export const CONVERSATION_TITLE_MAX_CHARS = 48;
export const NEW_CONVERSATION_TITLE = "New chat";
/** Message list counts as pinned to the bottom within this distance. */
export const NEAR_BOTTOM_PX = 96;
export const ELAPSED_TICK_MS = 250;
export const COPIED_FEEDBACK_MS = 1_500;
/** Raw model output kept in a turn card's detail (chars). */
export const TURN_DETAIL_RAW_MAX_CHARS = 4_000;
export const SCENE_CARD_THUMB_WIDTH = 320;
export const SCENE_CARD_THUMB_HEIGHT = 180;
/** Preset ids the settings UI special-cases (OpenRouter key reuse). */
export const OPENROUTER_PROVIDER_ID = "openrouter";
export const OPENROUTER_DECISION_PRESET_ID = "openrouter-systemone";
export const OPENROUTER_HOST = "openrouter.ai";
/** Bounds for the settings "test" actions so a dead endpoint cannot hang the UI. */
export const CONNECTION_TEST_TIMEOUT_MS = 20_000;
export const DECISION_TEST_TIMEOUT_MS = 20_000;
/** Model-list discovery deadline; generous for phone networks + the
 * buffered Tauri IPC proxy (30s timed out on-device, 2026-12-20). */
export const MODEL_LIST_TIMEOUT_MS = 90_000;
/**
 * Inspector turn grouping: decision entries carry no turn id, so consecutive
 * entries further apart than this start a new turn group (a repeated
 * turn-opening point also does; see settings-ui/inspectorModel.ts).
 */
export const DECISION_TURN_GAP_MS = 20_000;

export const PANELS: readonly { readonly id: PanelId; readonly label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "stage", label: "Stage" },
  { id: "settings", label: "Settings" },
  { id: "inspector", label: "Inspector" },
];

export const PROTOCOL_OPTIONS: readonly {
  readonly value: ProviderConfig["protocol"];
  readonly label: string;
}[] = [
  { value: "openai-chat", label: "OpenAI-compatible (chat completions)" },
  { value: "openai-responses", label: "OpenAI-compatible (responses)" },
  { value: "anthropic-messages", label: "Anthropic-compatible (messages)" },
];

export const AUTH_STYLE_OPTIONS: readonly {
  readonly value: ProviderConfig["authStyle"];
  readonly label: string;
}[] = [
  { value: "bearer", label: "Bearer token" },
  { value: "x-api-key", label: "x-api-key header" },
  { value: "none", label: "No key (local server)" },
];

/** Fallback custom provider before presets/settings load. */
export function defaultCustomProvider(): ProviderConfig {
  return {
    id: CUSTOM_PROVIDER_ID,
    name: "Custom provider",
    protocol: "openai-chat",
    baseUrl: "http://127.0.0.1:11434/v1",
    authStyle: "none",
    requiresKey: false,
    model: "",
    capabilities: {
      streaming: true,
      structuredOutput: "prompt-only",
      modelList: true,
      usage: true,
    },
    extraHeaders: {},
  };
}

export function defaultDecisionProvider(): DecisionProviderConfig {
  return {
    id: CUSTOM_PROVIDER_ID,
    name: "Custom decision provider",
    baseUrl: "https://api.typesafe.ai",
    path: MOCK_DECISION_PATH,
    model: "",
    requiresKey: true,
  };
}

export interface MockMode {
  readonly provider: ProviderConfig;
  readonly decisionProvider: DecisionProviderConfig;
}

/**
 * `?mock=1` preselection (e2e contract): custom OpenAI-chat provider at
 * `?mockBase=` (default local mock) + System-One decision endpoint on the
 * same host. Returns null outside mock mode.
 */
export function mockModeFromSearch(search: string): MockMode | null {
  const params = new URLSearchParams(search);
  if (params.get("mock") !== "1") return null;
  const baseUrl = stripTrailingSlash(params.get("mockBase") ?? DEFAULT_MOCK_BASE_URL);
  return {
    provider: {
      ...defaultCustomProvider(),
      name: "Mock provider (local)",
      baseUrl,
      model: MOCK_MODEL,
    },
    decisionProvider: {
      id: CUSTOM_PROVIDER_ID,
      name: "Mock decision (local)",
      baseUrl: originOf(baseUrl),
      path: MOCK_DECISION_PATH,
      model: MOCK_MODEL,
      requiresKey: false,
    },
  };
}

function stripTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return stripTrailingSlash(url.replace(/\/v1$/, ""));
  }
}
