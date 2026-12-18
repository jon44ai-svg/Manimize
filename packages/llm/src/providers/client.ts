import {
  LlmError,
  PROTOCOLS,
  STRUCTURED_MODES,
  type ChatRequest,
  type LlmPort,
  type ProviderConfig,
  type StructuredMode,
} from "../types.js";
import { completeAnthropic } from "./anthropic.js";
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

/** One degradation step when a provider rejects the structured field:
 * json-schema -> json-object -> prompt-only; tool-use -> prompt-only.
 * Prompt-only still works because the pipeline parses fenced/raw JSON. */
export function degradedMode(mode: StructuredMode): StructuredMode | null {
  if (mode === STRUCTURED_MODES.jsonSchema) return STRUCTURED_MODES.jsonObject;
  if (mode === STRUCTURED_MODES.jsonObject) return STRUCTURED_MODES.promptOnly;
  if (mode === STRUCTURED_MODES.toolUse) return STRUCTURED_MODES.promptOnly;
  return null;
}

const STRUCTURED_REJECTION =
  /response_format|json_schema|json_object|structured|text\.format|output_config|tool_choice|tools/i;

function isStructuredRejection(error: unknown): boolean {
  if (!(error instanceof LlmError)) return false;
  if (error.code !== "http") return false;
  if (error.status !== 400 && error.status !== 422) return false;
  return STRUCTURED_REJECTION.test(error.message);
}

async function completeWithDegradation(request: ChatRequest) {
  const dialect = dialectFor(request.provider);
  const mode = request.provider.capabilities.structuredOutput;
  try {
    return await dialect(request, mode);
  } catch (error) {
    const degraded = degradedMode(mode);
    const canDegrade =
      request.jsonSchema !== null && degraded !== null && isStructuredRejection(error);
    if (!canDegrade || degraded === null) throw error;
    // HTTP rejection happens before any delta is emitted, so the retry
    // cannot duplicate streamed text.
    return dialect(request, degraded);
  }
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
  return {
    complete: completeWithDegradation,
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
