import {
  AUTH_STYLES,
  PROTOCOLS,
  STRUCTURED_MODES,
  type ChatRequest,
  type FetchFn,
  type ProviderConfig,
  type StructuredMode,
} from "../types.js";
import { isRecord, parseJson, type JsonRecord } from "./json.js";

/** Shared fixtures for provider tests: a recording mock fetch, no network. */

export interface RecordedCall {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

export function providerWith(overrides: Partial<ProviderConfig>): ProviderConfig {
  return {
    id: "custom",
    name: "Custom",
    protocol: PROTOCOLS.openAiChat,
    baseUrl: "https://example.test/v1",
    authStyle: AUTH_STYLES.bearer,
    requiresKey: true,
    model: "test-model",
    capabilities: {
      streaming: true,
      structuredOutput: STRUCTURED_MODES.jsonSchema,
      modelList: true,
      usage: true,
    },
    extraHeaders: {},
    ...overrides,
  };
}

export function withMode(provider: ProviderConfig, mode: StructuredMode): ProviderConfig {
  return { ...provider, capabilities: { ...provider.capabilities, structuredOutput: mode } };
}

export function requestWith(
  provider: ProviderConfig,
  fetchFn: FetchFn,
  deltas: string[],
): ChatRequest {
  return {
    provider,
    apiKey: "sk-test-secret",
    messages: [
      { role: "system", content: "Be terse." },
      { role: "user", content: "Draw a circle." },
    ],
    maxOutputTokens: 512,
    jsonSchema: { type: "object", properties: { kind: { type: "string" } } },
    schemaName: "scene_envelope",
    signal: new AbortController().signal,
    fetchFn,
    onTextDelta: (delta) => deltas.push(delta),
  };
}

export function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export function sseResponse(events: readonly string[]): Response {
  const body = events.map((event) => `data: ${event}\n\n`).join("");
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}

export function mockFetch(respond: (call: RecordedCall, index: number) => Response): {
  fetchFn: FetchFn;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetchFn: FetchFn = (input, init) => {
    const headers: Record<string, string> = {};
    const rawHeaders = init.headers;
    if (
      rawHeaders !== undefined &&
      !Array.isArray(rawHeaders) &&
      !(rawHeaders instanceof Headers)
    ) {
      for (const [key, value] of Object.entries(rawHeaders)) headers[key] = value;
    }
    const call: RecordedCall = {
      url: input,
      method: init.method ?? "GET",
      headers,
      body: typeof init.body === "string" ? parseJson(init.body) : null,
    };
    calls.push(call);
    return Promise.resolve(respond(call, calls.length - 1));
  };
  return { fetchFn, calls };
}

export function bodyRecord(call: RecordedCall): JsonRecord {
  if (!isRecord(call.body)) throw new Error("expected JSON object body");
  return call.body;
}
