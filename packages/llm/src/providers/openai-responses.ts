import {
  LlmError,
  STRUCTURED_MODES,
  type ChatRequest,
  type ChatResult,
  type StructuredMode,
} from "../types.js";
import { appendReasoning, collectStream, resultOrEmpty, type StreamState } from "./dialect.js";
import { callProvider, readJsonBody } from "./http.js";
import { arrayField, isRecord, recordField, stringField, type JsonRecord } from "./json.js";
import { reasoningFields } from "./reasoning.js";
import { isEventStream } from "./sse.js";
import { mergeUsage, usageFrom } from "./usage.js";

/** OpenAI Responses dialect: input items in, output items / typed SSE
 * events out, structured output under text.format. */

function structuredFields(request: ChatRequest, mode: StructuredMode): JsonRecord {
  const schema = request.jsonSchema;
  if (schema === null || mode === STRUCTURED_MODES.promptOnly) return {};
  if (mode === STRUCTURED_MODES.jsonSchema) {
    return {
      text: {
        format: { type: "json_schema", name: request.schemaName, schema, strict: true },
      },
    };
  }
  if (mode === STRUCTURED_MODES.jsonObject) return { text: { format: { type: "json_object" } } };
  return {
    tools: [
      {
        type: "function",
        name: request.schemaName,
        description: "Return the structured result.",
        parameters: schema,
        strict: true,
      },
    ],
    tool_choice: { type: "function", name: request.schemaName },
  };
}

function buildBody(request: ChatRequest, mode: StructuredMode, stream: boolean): JsonRecord {
  return {
    model: request.provider.model,
    input: request.messages.map((message) => ({ role: message.role, content: message.content })),
    max_output_tokens: request.maxOutputTokens,
    stream,
    ...(request.provider.openRouterRouting ? { provider: request.provider.openRouterRouting } : {}),
    ...reasoningFields(request),
    ...structuredFields(request, mode),
  };
}

/** Text from output items: message/output_text parts or function arguments. */
function textFromOutput(payload: JsonRecord): string {
  let text = "";
  for (const item of arrayField(payload, "output")) {
    if (!isRecord(item)) continue;
    if (stringField(item, "type") === "function_call") {
      text += stringField(item, "arguments") ?? "";
      continue;
    }
    for (const part of arrayField(item, "content")) {
      if (isRecord(part) && stringField(part, "type") === "output_text") {
        text += stringField(part, "text") ?? "";
      }
    }
  }
  return text;
}

/** Reasoning summary/text from output items of type "reasoning". */
function reasoningFromOutput(payload: JsonRecord): string {
  let text = "";
  for (const item of arrayField(payload, "output")) {
    if (!isRecord(item) || stringField(item, "type") !== "reasoning") continue;
    for (const part of [...arrayField(item, "summary"), ...arrayField(item, "content")]) {
      if (isRecord(part)) text += stringField(part, "text") ?? "";
    }
  }
  return text;
}

function resultFromJson(request: ChatRequest, payload: unknown): ChatResult {
  if (!isRecord(payload)) {
    throw new LlmError("bad_response", `${request.provider.name} returned an unexpected shape.`);
  }
  return resultOrEmpty(request, {
    text: stringField(payload, "output_text") ?? textFromOutput(payload),
    reasoningText: reasoningFromOutput(payload),
    usage: usageFrom(recordField(payload, "usage")),
    model: stringField(payload, "model") ?? request.provider.model,
    finishReason: stringField(payload, "status"),
  });
}

function applyEvent(request: ChatRequest, state: StreamState, event: JsonRecord): void {
  const type = stringField(event, "type") ?? "";
  if (
    type === "response.reasoning_summary_text.delta" ||
    type === "response.reasoning_text.delta"
  ) {
    appendReasoning(state, stringField(event, "delta") ?? "");
    return;
  }
  if (type === "response.output_text.delta" || type === "response.function_call_arguments.delta") {
    const piece = stringField(event, "delta") ?? "";
    if (piece !== "") {
      state.text += piece;
      request.onTextDelta(piece);
    }
    return;
  }
  if (type === "error" || type === "response.failed") {
    throw new LlmError("bad_response", `${request.provider.name} reported a stream error.`);
  }
  const response = recordField(event, "response");
  if (response !== null) {
    state.model = stringField(response, "model") ?? state.model;
    state.finishReason = stringField(response, "status") ?? state.finishReason;
    state.usage = mergeUsage(state.usage, usageFrom(recordField(response, "usage")));
  }
}

export async function completeOpenAiResponses(
  request: ChatRequest,
  mode: StructuredMode,
): Promise<ChatResult> {
  const stream = request.provider.capabilities.streaming;
  const response = await callProvider({
    provider: request.provider,
    apiKey: request.apiKey,
    path: "/responses",
    method: "POST",
    body: buildBody(request, mode, stream),
    signal: request.signal,
    fetchFn: request.fetchFn,
  });
  if (stream && isEventStream(response))
    return collectStream(request, response, (state, event) => applyEvent(request, state, event));
  return resultFromJson(request, await readJsonBody(response, request.provider.name));
}
