import {
  LlmError,
  PROTOCOLS,
  type LlmPort,
  type ProviderConfig,
  type StructuredMode,
} from "../types.js";
import { completeAnthropic } from "./anthropic.js";
import { completeWithDegradation } from "./degradation.js";
import type { DialectComplete } from "./dialect.js";
import { callProvider, readJsonBody } from "./http.js";
import { arrayField, isRecord, stringField } from "./json.js";
import { completeOpenAiChat } from "./openai-chat.js";
import { completeOpenAiResponses } from "./openai-responses.js";

function dialectFor(provider: ProviderConfig): DialectComplete {
  if (provider.protocol === PROTOCOLS.openAiChat) return completeOpenAiChat;
  if (provider.protocol === PROTOCOLS.openAiResponses) return completeOpenAiResponses;
  if (provider.protocol === PROTOCOLS.anthropicMessages) return completeAnthropic;
  throw new LlmError("unsupported", `Unknown protocol for ${provider.name}.`);
}

/** Model ids from the shapes providers use: {data:[{id}]}, {models:[{id|name}]},
 * or a bare array (Together). Anything else is a bad_response, so the UI
 * falls back to a manually typed model id. */
export function modelIdsFrom(payload: unknown, providerName: string): readonly string[] {
  const items = Array.isArray(payload)
    ? payload
    : isRecord(payload)
      ? [...arrayField(payload, "data"), ...arrayField(payload, "models")]
      : [];
  const ids: string[] = [];
  for (const item of items) {
    if (!isRecord(item)) continue;
    const id = stringField(item, "id") ?? stringField(item, "name");
    if (id !== null && id !== "" && !ids.includes(id)) ids.push(id);
  }
  if (ids.length === 0) {
    throw new LlmError("bad_response", `${providerName} returned no model list.`);
  }
  return ids;
}

export function createLlmClient(): LlmPort {
  const learnedModes = new Map<string, StructuredMode>();
  return {
    complete: (request) =>
      completeWithDegradation(request, dialectFor(request.provider), learnedModes),
    async listModels(input) {
      if (!input.provider.capabilities.modelList) {
        throw new LlmError("unsupported", `${input.provider.name} does not list models.`);
      }
      const response = await callProvider({
        provider: input.provider,
        apiKey: input.apiKey,
        path: "/models",
        method: "GET",
        body: null,
        signal: input.signal,
        fetchFn: input.fetchFn,
      });
      const payload = await readJsonBody(response, input.provider.name);
      return modelIdsFrom(payload, input.provider.name);
    },
  };
}
