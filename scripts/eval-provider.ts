/**
 * Eval provider calls over plain fetch (no @manimize/llm import, so the
 * harness runs against any OpenAI-compatible / Anthropic-compatible /
 * System-One-compatible endpoint, including the mock). Keys are only ever
 * placed in auth headers; they are never logged or included in errors.
 */

export interface EvalProvider {
  readonly baseUrl: string;
  readonly model: string;
  readonly apiKey: string | null;
  readonly protocol: "openai-chat" | "anthropic-messages";
}

export interface EvalDecisionProvider {
  readonly baseUrl: string;
  readonly path: string;
  readonly model: string;
  readonly apiKey: string | null;
}

export interface ChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const trimSlash = (url: string): string => url.replace(/\/+$/, "");

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: Json,
  timeoutMs: number,
): Promise<Json> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  if (!response.ok)
    throw new Error(`HTTP ${response.status} from ${new URL(url).host}: ${text.slice(0, 200)}`);
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error(`non-object JSON from ${new URL(url).host}`);
  return parsed;
}

function openAiText(body: Json): string {
  const choices = Array.isArray(body["choices"]) ? body["choices"] : [];
  const first = choices.find(isRecord);
  const message = first !== undefined && isRecord(first["message"]) ? first["message"] : {};
  if (typeof message["content"] === "string") return message["content"];
  const calls = Array.isArray(message["tool_calls"]) ? message["tool_calls"].filter(isRecord) : [];
  const fn = calls[0] !== undefined && isRecord(calls[0]["function"]) ? calls[0]["function"] : {};
  return typeof fn["arguments"] === "string" ? fn["arguments"] : "";
}

function anthropicText(body: Json): string {
  const blocks = Array.isArray(body["content"]) ? body["content"].filter(isRecord) : [];
  const text = blocks.find((block) => block["type"] === "text");
  if (text !== undefined && typeof text["text"] === "string") return text["text"];
  const tool = blocks.find((block) => block["type"] === "tool_use");
  return tool === undefined ? "" : JSON.stringify(tool["input"] ?? {});
}

export async function completeChat(
  provider: EvalProvider,
  messages: readonly ChatMessage[],
  timeoutMs: number,
): Promise<string> {
  if (provider.protocol === "anthropic-messages") {
    const system = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n");
    const body = await postJson(
      `${trimSlash(provider.baseUrl)}/messages`,
      {
        ...(provider.apiKey === null ? {} : { "x-api-key": provider.apiKey }),
        "anthropic-version": "2023-06-01",
      },
      {
        model: provider.model,
        max_tokens: 4096,
        system,
        messages: messages.filter((m) => m.role !== "system"),
      },
      timeoutMs,
    );
    return anthropicText(body);
  }
  const body = await postJson(
    `${trimSlash(provider.baseUrl)}/chat/completions`,
    provider.apiKey === null ? {} : { authorization: `Bearer ${provider.apiKey}` },
    { model: provider.model, messages, response_format: { type: "json_object" } },
    timeoutMs,
  );
  return openAiText(body);
}

export async function decide(
  provider: EvalDecisionProvider,
  state: unknown,
  questionId: string,
  question: Json,
  timeoutMs: number,
): Promise<Json> {
  const body = await postJson(
    `${trimSlash(provider.baseUrl)}${provider.path}`,
    provider.apiKey === null ? {} : { authorization: `Bearer ${provider.apiKey}` },
    { model: provider.model, state, questions: { [questionId]: question } },
    timeoutMs,
  );
  const answers = isRecord(body["answers"]) ? body["answers"] : {};
  const answer = answers[questionId];
  if (!isRecord(answer)) throw new Error(`decision response missing answer ${questionId}`);
  return answer;
}
