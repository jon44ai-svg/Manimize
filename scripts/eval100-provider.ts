/**
 * Usage-aware chat completion for the 100-task eval: like eval-provider
 * but returns provider-reported tokens/cost (null when unreported).
 * Keys go only in auth headers, never logged.
 */
import type { ChatMessage, EvalProvider } from "./eval-provider.js";

export interface CompletionWithUsage {
  readonly text: string;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const trimSlash = (url: string): string => url.replace(/\/+$/, "");
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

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
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${new URL(url).host}: ${text.slice(0, 200)}`);
  }
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error(`non-object JSON from ${new URL(url).host}`);
  return parsed;
}

function openAiResult(body: Json): CompletionWithUsage {
  const choices = Array.isArray(body["choices"]) ? body["choices"] : [];
  const first = choices.find(isRecord);
  const message = first !== undefined && isRecord(first["message"]) ? first["message"] : {};
  const usage = isRecord(body["usage"]) ? body["usage"] : {};
  return {
    text: typeof message["content"] === "string" ? message["content"] : "",
    inputTokens: num(usage["prompt_tokens"]) ?? num(usage["input_tokens"]),
    outputTokens: num(usage["completion_tokens"]) ?? num(usage["output_tokens"]),
    costUsd: num(usage["cost"]),
  };
}

function anthropicResult(body: Json): CompletionWithUsage {
  const blocks = Array.isArray(body["content"]) ? body["content"].filter(isRecord) : [];
  const text = blocks.find((block) => block["type"] === "text");
  const usage = isRecord(body["usage"]) ? body["usage"] : {};
  return {
    text: text !== undefined && typeof text["text"] === "string" ? text["text"] : "",
    inputTokens: num(usage["input_tokens"]),
    outputTokens: num(usage["output_tokens"]),
    costUsd: null,
  };
}

const MAX_OUTPUT_TOKENS = 4_000;

export async function completeWithUsage(
  provider: EvalProvider,
  messages: readonly ChatMessage[],
  timeoutMs: number,
): Promise<CompletionWithUsage> {
  if (provider.protocol === "anthropic-messages") {
    const system = messages.find((message) => message.role === "system");
    const body = await postJson(
      `${trimSlash(provider.baseUrl)}/messages`,
      provider.apiKey === null
        ? { "anthropic-version": "2023-06-01" }
        : { "x-api-key": provider.apiKey, "anthropic-version": "2023-06-01" },
      {
        model: provider.model,
        max_tokens: MAX_OUTPUT_TOKENS,
        ...(system === undefined ? {} : { system: system.content }),
        messages: messages
          .filter((message) => message.role !== "system")
          .map((message) => ({ role: message.role, content: message.content })),
      },
      timeoutMs,
    );
    return anthropicResult(body);
  }
  const isOpenRouter = provider.baseUrl.includes("openrouter.ai");
  const body = await postJson(
    `${trimSlash(provider.baseUrl)}/chat/completions`,
    provider.apiKey === null ? {} : { authorization: `Bearer ${provider.apiKey}` },
    {
      model: provider.model,
      messages: messages.map((message) => ({ role: message.role, content: message.content })),
      max_tokens: MAX_OUTPUT_TOKENS,
      // OpenRouter cost reporting is opt-in.
      ...(isOpenRouter ? { usage: { include: true } } : {}),
    },
    timeoutMs,
  );
  return openAiResult(body);
}
