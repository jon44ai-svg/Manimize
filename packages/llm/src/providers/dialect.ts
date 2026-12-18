import {
  LlmError,
  type ChatRequest,
  type ChatResult,
  type StructuredMode,
  type TokenUsage,
} from "../types.js";
import { isRecord, numberField, parseJson, type JsonRecord } from "./json.js";
import { readSseEvents } from "./sse.js";

/** One protocol dialect. `mode` is the (possibly degraded) structured mode
 * the client selected for this attempt; dialects never re-decide policy. */
export type DialectComplete = (request: ChatRequest, mode: StructuredMode) => Promise<ChatResult>;

export const EMPTY_USAGE: TokenUsage = { inputTokens: null, outputTokens: null };

/** Usage from either naming family: prompt/completion or input/output. */
export function usageFrom(usage: JsonRecord | null): TokenUsage {
  if (usage === null) return EMPTY_USAGE;
  return {
    inputTokens: numberField(usage, "input_tokens") ?? numberField(usage, "prompt_tokens"),
    outputTokens: numberField(usage, "output_tokens") ?? numberField(usage, "completion_tokens"),
  };
}

export function mergeUsage(base: TokenUsage, next: TokenUsage): TokenUsage {
  return {
    inputTokens: next.inputTokens ?? base.inputTokens,
    outputTokens: next.outputTokens ?? base.outputTokens,
  };
}

/** Non-streaming turns still surface text once, so partial-render callers
 * see the same delta contract as streaming turns. */
export function emitWholeText(request: ChatRequest, text: string): void {
  if (text !== "") request.onTextDelta(text);
}

export interface StreamState {
  text: string;
  usage: TokenUsage;
  model: string;
  finishReason: string | null;
}

export function appendDelta(request: ChatRequest, state: StreamState, piece: string): void {
  if (piece === "") return;
  state.text += piece;
  request.onTextDelta(piece);
}

/** Shared SSE loop; dialects supply only their per-event interpretation. */
export async function collectStream(
  request: ChatRequest,
  response: Response,
  apply: (state: StreamState, event: JsonRecord) => void,
): Promise<ChatResult> {
  const state: StreamState = {
    text: "",
    usage: EMPTY_USAGE,
    model: request.provider.model,
    finishReason: null,
  };
  for await (const sse of readSseEvents(response)) {
    if (sse.data === "[DONE]") break;
    const event = parseJson(sse.data);
    if (isRecord(event)) apply(state, event);
  }
  if (state.text === "") {
    throw new LlmError("bad_response", `${request.provider.name} streamed no completion text.`);
  }
  return {
    text: state.text,
    usage: state.usage,
    model: state.model,
    finishReason: state.finishReason,
  };
}
