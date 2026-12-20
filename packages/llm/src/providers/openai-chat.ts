import {
  LlmError,
  STRUCTURED_MODES,
  type ChatRequest,
  type ChatResult,
  type StructuredMode,
} from "../types.js";
import { appendReasoning, collectStream, resultOrEmpty, type StreamState } from "./dialect.js";
import { callProvider, readJsonBody } from "./http.js";
import {
  arrayField,
  firstRecord,
  isRecord,
  recordField,
  stringField,
  textFromContent,
  type JsonRecord,
} from "./json.js";
import { reasoningFields } from "./reasoning.js";
import { isEventStream } from "./sse.js";
import { mergeUsage, openRouterUsageFields, usageFrom } from "./usage.js";

/** OpenAI Chat Completions dialect — the compatible-API lingua franca
 * (OpenAI, OpenRouter, Gemini compat, DeepSeek, Groq, Together, xAI,
 * Mistral, Ollama, LM Studio, any custom base URL). */

function structuredFields(request: ChatRequest, mode: StructuredMode): JsonRecord {
  const schema = request.jsonSchema;
  if (schema === null || mode === STRUCTURED_MODES.promptOnly) return {};
  if (mode === STRUCTURED_MODES.jsonSchema) {
    return {
      response_format: {
        type: "json_schema",
        json_schema: { name: request.schemaName, schema, strict: true },
      },
    };
  }
  if (mode === STRUCTURED_MODES.jsonObject) return { response_format: { type: "json_object" } };
  return {
    tools: [
      {
        type: "function",
        function: {
          name: request.schemaName,
          description: "Return the structured result.",
          parameters: schema,
          strict: true,
        },
      },
    ],
    tool_choice: { type: "function", function: { name: request.schemaName } },
  };
}

function buildBody(request: ChatRequest, mode: StructuredMode, stream: boolean): JsonRecord {
  return {
    model: request.provider.model,
    messages: request.messages.map((message) => ({ role: message.role, content: message.content })),
    max_tokens: request.maxOutputTokens,
    stream,
    ...(stream ? { stream_options: { include_usage: true } } : {}),
    // OpenRouter usage accounting is opt-in (docs/PROVIDERS.md); other
    // compatible endpoints may reject an unknown `usage` field, so it is
    // sent only where it is understood, streaming or not.
    ...openRouterUsageFields(request.provider),
    ...(request.provider.openRouterRouting ? { provider: request.provider.openRouterRouting } : {}),
    ...reasoningFields(request),
    ...structuredFields(request, mode),
  };
}

function toolArguments(message: JsonRecord): string {
  const call = firstRecord(arrayField(message, "tool_calls"));
  if (call === null) return "";
  const fn = recordField(call, "function");
  return fn === null ? "" : (stringField(fn, "arguments") ?? "");
}

/** Reasoning text from a message/delta: `reasoning` (OpenRouter) or
 * `reasoning_content` (DeepSeek-style); reasoning_details is only a
 * fallback so a provider sending both does not double-count. */
function reasoningFrom(message: JsonRecord): string {
  const direct =
    textFromContent(message["reasoning"]) || textFromContent(message["reasoning_content"]);
  if (direct !== "") return direct;
  let text = "";
  for (const detail of arrayField(message, "reasoning_details")) {
    if (isRecord(detail))
      text += stringField(detail, "text") ?? stringField(detail, "summary") ?? "";
  }
  return text;
}

function resultFromJson(request: ChatRequest, payload: unknown): ChatResult {
  if (!isRecord(payload)) {
    throw new LlmError("bad_response", `${request.provider.name} returned an unexpected shape.`);
  }
  const choice = firstRecord(arrayField(payload, "choices"));
  const message = choice === null ? null : recordField(choice, "message");
  const text =
    message === null ? "" : textFromContent(message["content"]) || toolArguments(message);
  return resultOrEmpty(request, {
    text,
    reasoningText: message === null ? "" : reasoningFrom(message),
    usage: usageFrom(recordField(payload, "usage")),
    model: stringField(payload, "model") ?? request.provider.model,
    finishReason: choice === null ? null : stringField(choice, "finish_reason"),
  });
}

function applyChunk(request: ChatRequest, state: StreamState, chunk: JsonRecord): void {
  state.model = stringField(chunk, "model") ?? state.model;
  state.usage = mergeUsage(state.usage, usageFrom(recordField(chunk, "usage")));
  const choice = firstRecord(arrayField(chunk, "choices"));
  if (choice === null) return;
  state.finishReason = stringField(choice, "finish_reason") ?? state.finishReason;
  const delta = recordField(choice, "delta");
  if (delta === null) return;
  appendReasoning(state, reasoningFrom(delta));
  const piece = textFromContent(delta["content"]) || toolArguments(delta);
  if (piece !== "") {
    state.text += piece;
    request.onTextDelta(piece);
  }
}

export async function completeOpenAiChat(
  request: ChatRequest,
  mode: StructuredMode,
): Promise<ChatResult> {
  const stream = request.provider.capabilities.streaming;
  const response = await callProvider({
    provider: request.provider,
    apiKey: request.apiKey,
    path: "/chat/completions",
    method: "POST",
    body: buildBody(request, mode, stream),
    signal: request.signal,
    fetchFn: request.fetchFn,
  });
  if (stream && isEventStream(response))
    return collectStream(request, response, (state, event) => applyChunk(request, state, event));
  return resultFromJson(request, await readJsonBody(response, request.provider.name));
}
