import type { DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import { defaultCustomProvider, defaultDecisionProvider } from "./config";
import { asString, isRecord } from "./normalize";

/** Provider config normalization from storage/import shapes. */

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
