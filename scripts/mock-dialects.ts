/** Anthropic-messages and System-One mock response dialects. */
import type { ServerResponse } from "node:http";
import { answerDecision } from "./mock-decision.js";
import { envelopeForPrompt, isSlowPrompt } from "./mock-envelope.js";
import type { Envelope } from "./mock-scenes.js";
import {
  isRecord,
  readTurn,
  sendJson,
  sseHead,
  str,
  streamChunks,
  tokenCounts,
  type Json,
  type Turn,
} from "./mock-shared.js";

function envelopeText(turn: Turn): { envelope: Envelope; text: string } {
  const envelope = envelopeForPrompt(turn.lastUser, turn.historyHasScene);
  return { envelope, text: JSON.stringify(envelope) };
}

export async function anthropicMessages(res: ServerResponse, body: Json): Promise<void> {
  const turn = readTurn(body);
  const { envelope, text } = envelopeText(turn);
  const counts = tokenCounts(turn, text);
  const usage = { input_tokens: counts.input, output_tokens: counts.output };
  const stopReason = turn.toolName === null ? "end_turn" : "tool_use";
  if (!turn.stream) {
    const block: Json =
      turn.toolName === null
        ? { type: "text", text }
        : { type: "tool_use", id: "toolu_mock_1", name: turn.toolName, input: envelope };
    const message = { id: "msg_mock_1", type: "message", role: "assistant", model: turn.model };
    sendJson(res, 200, {
      ...message,
      content: [block],
      stop_reason: stopReason,
      stop_sequence: null,
      usage,
    });
    return;
  }
  sseHead(res);
  const event = (name: string, data: Json): void => {
    res.write(`event: ${name}\ndata: ${JSON.stringify({ type: name, ...data })}\n\n`);
  };
  const start = { id: "msg_mock_1", type: "message", role: "assistant", model: turn.model };
  event("message_start", { message: { ...start, content: [], stop_reason: null, usage } });
  event("content_block_start", {
    index: 0,
    content_block:
      turn.toolName === null
        ? { type: "text", text: "" }
        : { type: "tool_use", id: "toolu_mock_1", name: turn.toolName, input: {} },
  });
  await streamChunks(res, text, isSlowPrompt(turn.lastUser), (part) =>
    event("content_block_delta", {
      index: 0,
      delta:
        turn.toolName === null
          ? { type: "text_delta", text: part }
          : { type: "input_json_delta", partial_json: part },
    }),
  );
  if (res.writableEnded || res.destroyed) return;
  event("content_block_stop", { index: 0 });
  event("message_delta", {
    delta: { stop_reason: stopReason, stop_sequence: null },
    usage: { output_tokens: counts.output },
  });
  event("message_stop", {});
  res.end();
}

export function systemOne(res: ServerResponse, body: Json): void {
  const questions = isRecord(body["questions"]) ? body["questions"] : {};
  const answers: Json = {};
  for (const [id, raw] of Object.entries(questions)) {
    const question = isRecord(raw) ? raw : {};
    answers[id] = answerDecision(body["state"], {
      type: str(question["type"]) || "noul",
      instructions: str(question["instructions"]),
      criteria: question["criteria"] ?? null,
    });
  }
  sendJson(res, 200, {
    model: str(body["model"]) || "mock-decision",
    answers,
    // cost mirrors OpenRouter's System-One usage.cost.
    usage: { input_tokens: 1, output_tokens: 1, cost: 0.000002 },
  });
}
