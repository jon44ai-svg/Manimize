/** OpenAI-chat mock dialect: streaming SSE + non-streaming, tool calls. */
import type { ServerResponse } from "node:http";
import { envelopeForPrompt, isSlowPrompt } from "./mock-envelope.ts";
import {
  isRecord,
  readTurn,
  sendJson,
  sseHead,
  streamChunks,
  tokenCounts,
  type Json,
} from "./mock-shared.ts";

export async function openAiChat(res: ServerResponse, body: Json): Promise<void> {
  const turn = readTurn(body);
  const text = JSON.stringify(envelopeForPrompt(turn.lastUser, turn.historyHasScene));
  const counts = tokenCounts(turn, text);
  const usage = {
    prompt_tokens: counts.input,
    completion_tokens: counts.output,
    total_tokens: counts.input + counts.output,
  };
  const base = { id: "chatcmpl-mock-1", created: 1700000000, model: turn.model };
  if (!turn.stream) {
    const message: Json =
      turn.toolName === null
        ? { role: "assistant", content: text }
        : {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "call_mock_1",
                type: "function",
                function: { name: turn.toolName, arguments: text },
              },
            ],
          };
    sendJson(res, 200, {
      ...base,
      object: "chat.completion",
      choices: [
        { index: 0, message, finish_reason: turn.toolName === null ? "stop" : "tool_calls" },
      ],
      usage,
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
  await streamChunks(res, text, isSlowPrompt(turn.lastUser), (part) =>
    chunk(
      turn.toolName === null
        ? { content: part }
        : {
            tool_calls: [
              {
                index: 0,
                id: "call_mock_1",
                type: "function",
                function: { name: turn.toolName, arguments: part },
              },
            ],
          },
      null,
    ),
  );
  if (res.writableEnded || res.destroyed) return;
  chunk({}, turn.toolName === null ? "stop" : "tool_calls");
  if (isRecord(body["stream_options"]) && body["stream_options"]["include_usage"] === true) {
    res.write(
      `data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [], usage })}\n\n`,
    );
  }
  res.end("data: [DONE]\n\n");
}
