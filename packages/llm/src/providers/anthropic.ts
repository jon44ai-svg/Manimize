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

/** Anthropic Messages dialect: system is top-level, structured output is a
 * forced tool whose input is the result JSON. json-object has no wire field
 * here, so it behaves as prompt-only (documented in docs/PROVIDERS.md). */

function structuredFields(request: ChatRequest, mode: StructuredMode): JsonRecord {
  const schema = request.jsonSchema;
  if (schema === null) return {};
  if (mode === STRUCTURED_MODES.toolUse) {
    return {
      tools: [
        {
          name: request.schemaName,
          description: "Return the structured result.",
          input_schema: schema,
        },
      ],
      tool_choice: { type: "tool", name: request.schemaName },
    };
  }
  if (mode === STRUCTURED_MODES.jsonSchema) {
    return { output_config: { format: { type: "json_schema", schema } } };
  }
  return {};
}

function buildBody(request: ChatRequest, mode: StructuredMode, stream: boolean): JsonRecord {
  const system = request.messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const turns = request.messages
    .filter((message) => message.role !== "system")
    .map((message) => ({ role: message.role, content: message.content }));
  return {
    model: request.provider.model,
    max_tokens: request.maxOutputTokens,
    ...(system === "" ? {} : { system }),
    messages: turns,
    stream,
    ...(request.provider.openRouterRouting ? { provider: request.provider.openRouterRouting } : {}),
    ...reasoningFields(request),
    ...structuredFields(request, mode),
  };
}

function textFromBlocks(payload: JsonRecord): string {
  let text = "";
  for (const block of arrayField(payload, "content")) {
    if (!isRecord(block)) continue;
    const type = stringField(block, "type");
    if (type === "text") text += stringField(block, "text") ?? "";
    if (type === "tool_use") text += JSON.stringify(block["input"] ?? {});
  }
  return text;
}

/** Extended-thinking blocks; redacted_thinking carries no readable text. */
function reasoningFromBlocks(payload: JsonRecord): string {
  let text = "";
  for (const block of arrayField(payload, "content")) {
    if (isRecord(block) && stringField(block, "type") === "thinking") {
      text += stringField(block, "thinking") ?? "";
    }
  }
  return text;
}

function resultFromJson(request: ChatRequest, payload: unknown): ChatResult {
  if (!isRecord(payload)) {
    throw new LlmError("bad_response", `${request.provider.name} returned an unexpected shape.`);
  }
  return resultOrEmpty(request, {
    text: textFromBlocks(payload),
    reasoningText: reasoningFromBlocks(payload),
    usage: usageFrom(recordField(payload, "usage")),
    model: stringField(payload, "model") ?? request.provider.model,
    finishReason: stringField(payload, "stop_reason"),
  });
}

function applyEvent(request: ChatRequest, state: StreamState, event: JsonRecord): void {
  const type = stringField(event, "type") ?? "";
  if (type === "error") {
    throw new LlmError("bad_response", `${request.provider.name} reported a stream error.`);
  }
  if (type === "message_start") {
    const message = recordField(event, "message");
    if (message !== null) {
      state.model = stringField(message, "model") ?? state.model;
      state.usage = mergeUsage(state.usage, usageFrom(recordField(message, "usage")));
    }
  }
  if (type === "content_block_delta") {
    const delta = recordField(event, "delta");
    if (delta !== null) {
      if (stringField(delta, "type") === "thinking_delta") {
        appendReasoning(state, stringField(delta, "thinking") ?? "");
      }
      const piece = stringField(delta, "text") ?? stringField(delta, "partial_json") ?? "";
      if (piece !== "") {
        state.text += piece;
        request.onTextDelta(piece);
      }
    }
  }
  if (type === "message_delta") {
    state.usage = mergeUsage(state.usage, usageFrom(recordField(event, "usage")));
    const delta = recordField(event, "delta");
    if (delta !== null)
      state.finishReason = stringField(delta, "stop_reason") ?? state.finishReason;
  }
}

export async function completeAnthropic(
  request: ChatRequest,
  mode: StructuredMode,
): Promise<ChatResult> {
  const stream = request.provider.capabilities.streaming;
  const response = await callProvider({
    provider: request.provider,
    apiKey: request.apiKey,
    path: "/messages",
    method: "POST",
    body: buildBody(request, mode, stream),
    signal: request.signal,
    fetchFn: request.fetchFn,
  });
  if (stream && isEventStream(response))
    return collectStream(request, response, (state, event) => applyEvent(request, state, event));
  return resultFromJson(request, await readJsonBody(response, request.provider.name));
}
