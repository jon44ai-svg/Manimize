import type { ChatRequest, ChatResult, StructuredMode, TokenUsage } from "../types.js";
import { EmptyCompletionError } from "./empty-completion.js";
import { isRecord, parseJson, recordField, stringField, type JsonRecord } from "./json.js";
import { readSseEvents } from "./sse.js";
import { EMPTY_USAGE } from "./usage.js";

/** One protocol dialect. `mode` is the (possibly degraded) structured mode
 * the client selected for this attempt; dialects never re-decide policy. */
export type DialectComplete = (request: ChatRequest, mode: StructuredMode) => Promise<ChatResult>;

/** Non-streaming turns still surface text once, so partial-render callers
 * see the same delta contract as streaming turns. */
export function emitWholeText(request: ChatRequest, text: string): void {
  if (text !== "") request.onTextDelta(text);
}

export interface StreamState {
  text: string;
  reasoningText: string;
  usage: TokenUsage;
  model: string;
  finishReason: string | null;
  servedBy: string | null;
}

export function appendDelta(request: ChatRequest, state: StreamState, piece: string): void {
  if (piece === "") return;
  state.text += piece;
  request.onTextDelta(piece);
}

/** Reasoning accumulates silently: it is not answer text, so it never
 * goes through onTextDelta (partial-scene parsing must not see it). */
export function appendReasoning(state: StreamState, piece: string): void {
  state.reasoningText += piece;
}

/** Shared SSE loop; dialects supply only their per-event interpretation.
 * An empty stream throws EmptyCompletionError with everything learned
 * (finish reason, reasoning, usage) for the retry layer. */
export async function collectStream(
  request: ChatRequest,
  response: Response,
  apply: (state: StreamState, event: JsonRecord) => void,
): Promise<ChatResult> {
  const state: StreamState = {
    text: "",
    reasoningText: "",
    usage: EMPTY_USAGE,
    model: request.provider.model,
    finishReason: null,
    servedBy: null,
  };
  for await (const sse of readSseEvents(response)) {
    if (sse.data === "[DONE]") break;
    const event = parseJson(sse.data);
    if (isRecord(event)) apply(state, event);
  }
  if (state.text === "") {
    throw new EmptyCompletionError({
      providerName: request.provider.name,
      streamed: true,
      finishReason: state.finishReason,
      reasoningText: state.reasoningText,
      usage: state.usage,
      model: state.model,
    });
  }
  return {
    text: state.text,
    reasoningText: state.reasoningText,
    usage: state.usage,
    model: state.model,
    finishReason: state.finishReason,
    servedBy: state.servedBy,
  };
}

/** Non-streaming result, or EmptyCompletionError when there is no answer
 * text. streamed is false: this response already arrived whole, so the
 * retry layer must not re-ask the same way. */
export function resultOrEmpty(
  request: ChatRequest,
  parts: {
    readonly text: string;
    readonly reasoningText: string;
    readonly usage: TokenUsage;
    readonly model: string;
    readonly finishReason: string | null;
    readonly servedBy?: string | null;
  },
): ChatResult {
  if (parts.text === "") {
    throw new EmptyCompletionError({
      providerName: request.provider.name,
      streamed: false,
      finishReason: parts.finishReason,
      reasoningText: parts.reasoningText,
      usage: parts.usage,
      model: parts.model,
    });
  }
  emitWholeText(request, parts.text);
  return parts;
}

/** Inference provider that served a call, from OpenRouter response
 * metadata: top-level `provider` / `provider_name`, or
 * `metadata.provider_name` (error shape). Null when unreported. */
export function servedByFrom(payload: JsonRecord): string | null {
  const direct = stringField(payload, "provider") ?? stringField(payload, "provider_name");
  if (direct !== null && direct.trim().length > 0) return direct;
  const metadata = recordField(payload, "metadata");
  const nested = metadata === null ? null : stringField(metadata, "provider_name");
  return nested !== null && nested.trim().length > 0 ? nested : null;
}
