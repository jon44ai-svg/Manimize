import type { DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import { defaultCustomProvider, defaultDecisionProvider } from "./config";
import {
  asDecisionLog,
  asNumber,
  asPythonRun,
  asScene,
  asString,
  asUsage,
  isRecord,
} from "./normalize";
import type {
  ChatMessageView,
  ProjectSnapshot,
  SettingsView,
  TurnOutcome,
  TurnStatusView,
} from "./types";

/** Normalization for settings/project shapes coming back from storage. */

const asProtocol = (value: unknown): ProviderConfig["protocol"] =>
  value === "openai-responses" || value === "anthropic-messages" ? value : "openai-chat";
const asAuthStyle = (value: unknown): ProviderConfig["authStyle"] =>
  value === "bearer" || value === "x-api-key" ? value : "none";
type StructuredMode = ProviderConfig["capabilities"]["structuredOutput"];
const asStructuredMode = (value: unknown): StructuredMode =>
  value === "json-schema" || value === "tool-use" || value === "json-object"
    ? value
    : "prompt-only";

export function asProvider(value: unknown): ProviderConfig | null {
  if (!isRecord(value)) return null;
  const baseUrl = asString(value["baseUrl"]);
  if (baseUrl === null) return null;
  const fallback = defaultCustomProvider();
  const capabilities = isRecord(value["capabilities"]) ? value["capabilities"] : {};
  return {
    id: asString(value["id"]) ?? fallback.id,
    name: asString(value["name"]) ?? fallback.name,
    protocol: asProtocol(value["protocol"]),
    baseUrl,
    authStyle: asAuthStyle(value["authStyle"]),
    requiresKey: value["requiresKey"] === true,
    model: typeof value["model"] === "string" ? value["model"] : "",
    capabilities: {
      streaming: capabilities["streaming"] !== false,
      structuredOutput: asStructuredMode(capabilities["structuredOutput"]),
      modelList: capabilities["modelList"] !== false,
      usage: capabilities["usage"] !== false,
    },
    extraHeaders: {},
  };
}

export function asDecisionProvider(value: unknown): DecisionProviderConfig | null {
  if (!isRecord(value)) return null;
  const baseUrl = asString(value["baseUrl"]);
  if (baseUrl === null) return null;
  const fallback = defaultDecisionProvider();
  return {
    id: asString(value["id"]) ?? fallback.id,
    name: asString(value["name"]) ?? fallback.name,
    baseUrl,
    path: asString(value["path"]) ?? fallback.path,
    model: typeof value["model"] === "string" ? value["model"] : "",
    requiresKey: value["requiresKey"] === true,
  };
}

export function normalizeSettings(value: unknown): SettingsView | null {
  if (!isRecord(value)) return null;
  const provider = asProvider(value["provider"]);
  if (provider === null) return null;
  return {
    provider,
    decisionEnabled: value["decisionEnabled"] === true,
    decisionProvider: asDecisionProvider(value["decisionProvider"]) ?? defaultDecisionProvider(),
    rememberKey: value["rememberKey"] === true,
  };
}

const TURN_OUTCOMES: readonly TurnOutcome[] = [
  "scene",
  "patch",
  "explain",
  "clarify",
  "python",
  "failed",
  "cancelled",
  "unknown",
];

function asTurn(value: unknown): TurnStatusView | null {
  if (!isRecord(value)) return null;
  const outcome = TURN_OUTCOMES.find((candidate) => candidate === value["outcome"]);
  const providerLabel = asString(value["providerLabel"]);
  if (outcome === undefined || providerLabel === null) return null;
  const detail: string[] = [];
  if (Array.isArray(value["detail"])) {
    for (const line of value["detail"]) {
      if (typeof line === "string") detail.push(line);
    }
  }
  return {
    outcome,
    attempts: asNumber(value["attempts"]),
    elapsedMs: asNumber(value["elapsedMs"]),
    providerLabel,
    detail,
  };
}

function asMessages(value: unknown): readonly ChatMessageView[] {
  if (!Array.isArray(value)) return [];
  const messages: ChatMessageView[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const role = asString(item["role"]);
    const text = asString(item["text"]) ?? asString(item["content"]);
    if (text === null || (role !== "user" && role !== "assistant" && role !== "system")) continue;
    messages.push({
      id: asString(item["id"]) ?? `msg-${messages.length}`,
      role,
      text,
      at: asString(item["at"]) ?? new Date().toISOString(),
      usage: asUsage(item["usage"]),
      scene: asScene(item["scene"]),
      python: asPythonRun(item["python"]),
      turn: asTurn(item["turn"]),
    });
  }
  return messages;
}

export function normalizeProject(value: unknown): ProjectSnapshot | null {
  if (!isRecord(value)) return null;
  const scene = asScene(value["scene"]);
  if (scene === null) return null;
  return {
    version: 1,
    exportedAt: asString(value["exportedAt"]) ?? new Date().toISOString(),
    messages: asMessages(value["messages"]),
    scene,
    decisionLog: asDecisionLog(value["decisionLog"]),
    provider: asProvider(value["provider"]) ?? defaultCustomProvider(),
    decisionProvider: asDecisionProvider(value["decisionProvider"]),
  };
}
