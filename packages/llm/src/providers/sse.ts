import { LlmError } from "../types.js";

export interface SseEvent {
  readonly event: string;
  readonly data: string;
}

/** Parse one SSE block (lines between blank lines); null for comments/empty. */
export function parseSseBlock(block: string): SseEvent | null {
  let event = "message";
  const dataLines: string[] = [];
  for (const rawLine of block.split("\n")) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice("event:".length).trim();
    if (line.startsWith("data:")) dataLines.push(line.slice("data:".length).trimStart());
  }
  if (dataLines.length === 0) return null;
  return { event, data: dataLines.join("\n") };
}

function splitBlocks(buffer: string): { blocks: string[]; rest: string } {
  const normalized = buffer.replaceAll("\r\n", "\n");
  const parts = normalized.split("\n\n");
  const rest = parts.pop() ?? "";
  return { blocks: parts, rest };
}

/**
 * Stream SSE events from a fetch Response body. Handles chunk boundaries,
 * CRLF, keep-alive comments and multi-line data. The caller interprets
 * dialect payloads (including the OpenAI "[DONE]" sentinel).
 */
export async function* readSseEvents(response: Response): AsyncGenerator<SseEvent> {
  const body = response.body;
  if (body === null) throw new LlmError("bad_response", "Provider returned no response body.");
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const split = splitBlocks(buffer);
    buffer = split.rest;
    for (const block of split.blocks) {
      const parsed = parseSseBlock(block);
      if (parsed !== null) yield parsed;
    }
  }
  buffer += decoder.decode();
  const tail = parseSseBlock(buffer);
  if (tail !== null) yield tail;
}

export function isEventStream(response: Response): boolean {
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("text/event-stream");
}
