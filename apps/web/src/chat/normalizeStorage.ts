import type { DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import { defaultCustomProvider, defaultDecisionProvider } from "./config";
import { asDecisionLog, asScene, asString, isRecord } from "./normalize";
import type { ChatMessageView, ProjectSnapshot, SettingsView } from "./types";

/** Normalization for settings/project shapes coming back from storage. */

function asProtocol(value: unknown): ProviderConfig["protocol"] {
  if (value === "openai-responses" || value === "anthropic-messages") return value;
  return "openai-chat";
}

function asAuthStyle(value: unknown): ProviderConfig["authStyle"] {
  if (value === "bearer" || value === "x-api-key") return value;
  return "none";
}

function asStructuredMode(value: unknown): ProviderConfig["capabilities"]["structuredOutput"] {
  if (value === "json-schema" || value === "tool-use" || value === "json-object") return value;
  return "prompt-only";
}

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
