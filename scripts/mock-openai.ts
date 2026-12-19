/**
 * OpenAI-chat mock dialect: streaming SSE + non-streaming, tool calls.
 * Usage accounting mirrors OpenRouter: `usage.cost` appears only when the
 * request opts in with `"usage": {"include": true}`, and the streaming
 * usage chunk (empty choices) is sent when either that or
 * stream_options.include_usage asks for it. Model mock-reasoning-only
 * streams reasoning deltas and finishes with no answer text (the client
 * should retry non-streaming, where it answers normally).
 */
import type { ServerResponse } from "node:http";
import { envelopeForPrompt, isSlowPrompt } from "./mock-envelope.js";
import {
  isRecord,
  readTurn,
  sendJson,
  sseHead,
  streamChunks,
  tokenCounts,
  type Json,
} from "./mock-shared.js";

export const REASONING_ONLY_MODEL = "mock-reasoning-only";
const REASONING_TEXT =
  "Thinking about the scene layout, the parameters, and which template fits best. ".repeat(4);
/** Deterministic fake price: one micro-dollar per token. */
const MOCK_COST_PER_TOKEN_USD = 0.000001;

const toolCall = (name: string, args: string): Json => ({
  id: "call_mock_1",
  type: "function",
  function: { name, arguments: args },
});

function usageFor(body: Json, input: number, output: number, reasoningTokens: number): Json {
  const usage: Json = {
    prompt_tokens: input,
    completion_tokens: output,
    total_tokens: input + output,
  };
  if (reasoningTokens > 0) {
    usage["completion_tokens_details"] = { reasoning_tokens: reasoningTokens };
  }
  if (isRecord(body["usage"]) && body["usage"]["include"] === true) {
    usage["cost"] = Number(((input + output) * MOCK_COST_PER_TOKEN_USD).toFixed(6));
  }
  return usage;
}

function wantsStreamUsage(body: Json): boolean {
  const streamOptions = body["stream_options"];
  const usageOptIn = body["usage"];
  return (
    (isRecord(streamOptions) && streamOptions["include_usage"] === true) ||
    (isRecord(usageOptIn) && usageOptIn["include"] === true)
  );
}

export async function openAiChat(res: ServerResponse, body: Json): Promise<void> {
  const turn = readTurn(body);
  const text = JSON.stringify(envelopeForPrompt(turn.lastUser, turn.historyHasScene));
  const counts = tokenCounts(turn, text);
  const reasoningOnly = turn.model === REASONING_ONLY_MODEL;
  const reasoningTokens = reasoningOnly ? Math.ceil(REASONING_TEXT.length / 4) : 0;
  const base = { id: "chatcmpl-mock-1", created: 1700000000, model: turn.model };
  if (!turn.stream) {
    const message: Json =
      turn.toolName === null
        ? { role: "assistant", content: text }
        : {
            role: "assistant",
            content: null,
            tool_calls: [toolCall(turn.toolName, text)],
          };
    if (reasoningOnly) message["reasoning"] = REASONING_TEXT;
    sendJson(res, 200, {
      ...base,
      object: "chat.completion",
      choices: [
        { index: 0, message, finish_reason: turn.toolName === null ? "stop" : "tool_calls" },
      ],
      usage: usageFor(body, counts.input, counts.output + reasoningTokens, reasoningTokens),
    });
    return;
  }
  sseHead(res);
  const chunk = (delta: Json, finish: string | null): void => {
    res.write(
      `data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`,
    );
  };
  chunk({ role: "assistant", content: "" }, null);
  if (reasoningOnly) {
    await streamChunks(res, REASONING_TEXT, false, (part) => chunk({ reasoning: part }, null));
    if (res.writableEnded || res.destroyed) return;
    chunk({}, "length");
    if (wantsStreamUsage(body)) {
      const usage = usageFor(body, counts.input, reasoningTokens, reasoningTokens);
      res.write(
        `data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [], usage })}\n\n`,
      );
    }
    res.end("data: [DONE]\n\n");
    return;
  }
  await streamChunks(res, text, isSlowPrompt(turn.lastUser), (part) =>
    chunk(
      turn.toolName === null
        ? { content: part }
        : {
            tool_calls: [{ index: 0, ...toolCall(turn.toolName, part) }],
          },
      null,
    ),
  );
  if (res.writableEnded || res.destroyed) return;
  chunk({}, turn.toolName === null ? "stop" : "tool_calls");
  if (wantsStreamUsage(body)) {
    const usage = usageFor(body, counts.input, counts.output, reasoningTokens);
    res.write(
      `data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [], usage })}\n\n`,
    );
  }
  res.end("data: [DONE]\n\n");
}
