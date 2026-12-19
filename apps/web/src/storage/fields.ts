import {
  AUTH_STYLES,
  DECISION_POINTS,
  PROTOCOLS,
  STRUCTURED_MODES,
  type DecisionLogEntry,
  type DecisionProviderConfig,
  type ProviderConfig,
} from "@manimize/llm";
import {
  booleanField,
  isRecord,
  numberField,
  numberRecord,
  oneOf,
  stringField,
  stringRecord,
} from "./guards.js";

export { parseStoredMessage } from "./fieldsMessage.js";

/** Field-by-field parsers for config/message/log records (see guards.ts). */

/** Decision usage; absent on entries persisted before it existed. */
function parseTokenUsage(value: unknown): DecisionLogEntry["usage"] {
  if (!isRecord(value)) return null;
  return {
    inputTokens: numberField(value, "inputTokens"),
    outputTokens: numberField(value, "outputTokens"),
    costUsd: numberField(value, "costUsd"),
    reasoningTokens: numberField(value, "reasoningTokens"),
  };
}

const DECISION_SOURCES: readonly DecisionLogEntry["source"][] = ["jev", "fallback"];

export function parseProviderConfig(value: unknown): ProviderConfig | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, "id");
  const name = stringField(value, "name");
  const protocol = oneOf(stringField(value, "protocol"), Object.values(PROTOCOLS));
  const baseUrl = stringField(value, "baseUrl");
  const authStyle = oneOf(stringField(value, "authStyle"), Object.values(AUTH_STYLES));
  const requiresKey = booleanField(value, "requiresKey");
  const model = stringField(value, "model");
  const extraHeaders = stringRecord(value["extraHeaders"]);
  const capabilities = value["capabilities"];
  if (
    id === null ||
    name === null ||
    protocol === null ||
    baseUrl === null ||
    authStyle === null ||
    requiresKey === null ||
    model === null ||
    extraHeaders === null ||
    !isRecord(capabilities)
  ) {
    return null;
  }
  const streaming = booleanField(capabilities, "streaming");
  const structuredOutput = oneOf(
    stringField(capabilities, "structuredOutput"),
    Object.values(STRUCTURED_MODES),
  );
  const modelList = booleanField(capabilities, "modelList");
  const usage = booleanField(capabilities, "usage");
  if (streaming === null || structuredOutput === null || modelList === null || usage === null) {
    return null;
  }
  return {
    id,
    name,
    protocol,
    baseUrl,
    authStyle,
    requiresKey,
    model,
    extraHeaders,
    capabilities: { streaming, structuredOutput, modelList, usage },
  };
}

export function parseDecisionProviderConfig(value: unknown): DecisionProviderConfig | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, "id");
  const name = stringField(value, "name");
  const baseUrl = stringField(value, "baseUrl");
  const path = stringField(value, "path");
  const model = stringField(value, "model");
  const requiresKey = booleanField(value, "requiresKey");
  if (
    id === null ||
    name === null ||
    baseUrl === null ||
    path === null ||
    model === null ||
    requiresKey === null
  ) {
    return null;
  }
  return { id, name, baseUrl, path, model, requiresKey };
}

export function parseDecisionLogEntry(value: unknown): DecisionLogEntry | null {
  if (!isRecord(value)) return null;
  const id = stringField(value, "id");
  const at = stringField(value, "at");
  const point = oneOf(stringField(value, "point"), Object.values(DECISION_POINTS));
  const source = oneOf(stringField(value, "source"), DECISION_SOURCES);
  const summary = stringField(value, "summary");
  const probabilities = numberRecord(value["probabilities"]);
  const latencyMs = numberField(value, "latencyMs");
  if (
    id === null ||
    at === null ||
    point === null ||
    source === null ||
    summary === null ||
    probabilities === null ||
    latencyMs === null
  ) {
    return null;
  }
  return {
    id,
    at,
    point,
    source,
    summary,
    probabilities,
    latencyMs,
    usage: parseTokenUsage(value["usage"]),
  };
}
