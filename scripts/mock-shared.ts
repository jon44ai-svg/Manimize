/** Shared request parsing + response helpers for the mock dialects. */
import type { ServerResponse } from "node:http";

export type Json = Record<string, unknown>;
export const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export const str = (value: unknown): string => (typeof value === "string" ? value : "");

function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (isRecord(part) ? str(part["text"]) || contentText(part["content"]) : ""))
    .join("\n");
}

export interface Turn {
  readonly model: string;
  readonly stream: boolean;
  readonly lastUser: string;
  readonly historyHasScene: boolean;
  readonly toolName: string | null;
  readonly inputChars: number;
}

/** Normalize an OpenAI-chat or Anthropic-messages body into one turn. */
export function readTurn(body: Json): Turn {
  const messages = Array.isArray(body["messages"]) ? body["messages"].filter(isRecord) : [];
  const nonSystem = messages.filter((message) => message["role"] !== "system");
  const users = nonSystem.filter((message) => message["role"] === "user");
  const joined = nonSystem.map((message) => contentText(message["content"])).join("\n");
  const tools = Array.isArray(body["tools"]) ? body["tools"].filter(isRecord) : [];
  const firstTool = tools[0];
  const toolName =
    firstTool === undefined || body["tool_choice"] === "none"
      ? null
      : str(isRecord(firstTool["function"]) ? firstTool["function"]["name"] : firstTool["name"]) ||
        null;
  return {
    model: str(body["model"]) || "mock-1",
    stream: body["stream"] === true,
    lastUser: contentText(users[users.length - 1]?.["content"]),
    historyHasScene:
      joined.includes('"kind": "scene"') ||
      joined.includes('"kind":"scene"') ||
      joined.includes('"nodes"'),
    toolName,
    inputChars: joined.length + contentText(body["system"]).length,
  };
}

export const tokenCounts = (turn: Turn, output: string): { input: number; output: number } => ({
  input: Math.max(1, Math.ceil(turn.inputChars / 4)),
  output: Math.max(1, Math.ceil(output.length / 4)),
});

export function sendJson(res: ServerResponse, status: number, body: Json): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Emit text in deterministic chunks; "slow" prompts stretch this for cancel tests. */
export async function streamChunks(
  res: ServerResponse,
  text: string,
  slow: boolean,
  write: (chunk: string) => void,
): Promise<void> {
  const size = slow ? 16 : 48;
  for (let index = 0; index < text.length; index += size) {
    if (res.writableEnded || res.destroyed) return;
    write(text.slice(index, index + size));
    await sleep(slow ? 250 : 2);
  }
}

export function sseHead(res: ServerResponse): void {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
}
