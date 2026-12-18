import { AUTH_STYLES, LlmError, PROTOCOLS, type FetchFn, type ProviderConfig } from "../types.js";
import { parseJson } from "./json.js";
import { providerErrorMessage, sanitize } from "./provider-error.js";

/** Anthropic wire constants (docs/PROVIDERS.md). The browser-access header is
 * what lets a web page call api.anthropic.com directly with a user key. */
export const ANTHROPIC_HEADERS = {
  version: "2023-06-01",
  browserAccess: "true",
} as const;

export function assertKeyPresent(provider: ProviderConfig, apiKey: string | null): void {
  if (provider.requiresKey && (apiKey === null || apiKey.trim() === "")) {
    throw new LlmError("missing_key", `${provider.name} needs an API key.`);
  }
}

/** Auth + protocol headers. extraHeaders may add, never override auth. */
export function buildHeaders(
  provider: ProviderConfig,
  apiKey: string | null,
): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...provider.extraHeaders,
  };
  if (provider.protocol === PROTOCOLS.anthropicMessages) {
    headers["anthropic-version"] = ANTHROPIC_HEADERS.version;
    headers["anthropic-dangerous-direct-browser-access"] = ANTHROPIC_HEADERS.browserAccess;
  }
  if (apiKey !== null && apiKey !== "" && provider.authStyle !== AUTH_STYLES.none) {
    if (provider.authStyle === AUTH_STYLES.bearer) headers["authorization"] = `Bearer ${apiKey}`;
    if (provider.authStyle === AUTH_STYLES.xApiKey) headers["x-api-key"] = apiKey;
  }
  return headers;
}

export function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

function isAbort(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return error instanceof Error && error.name === "AbortError";
}

export interface HttpCall {
  readonly provider: ProviderConfig;
  readonly apiKey: string | null;
  readonly path: string;
  readonly method: "GET" | "POST";
  readonly body: unknown;
  readonly signal: AbortSignal;
  readonly fetchFn: FetchFn;
}

/** One HTTP round-trip. Non-2xx, network and abort failures become LlmError;
 * messages are sanitized so a key can never leak through an error. */
export async function callProvider(call: HttpCall): Promise<Response> {
  assertKeyPresent(call.provider, call.apiKey);
  let response: Response;
  try {
    response = await call.fetchFn(joinUrl(call.provider.baseUrl, call.path), {
      method: call.method,
      headers: buildHeaders(call.provider, call.apiKey),
      body: call.body === null ? null : JSON.stringify(call.body),
      signal: call.signal,
    });
  } catch (error) {
    if (isAbort(error, call.signal)) throw new LlmError("aborted", "Request cancelled.");
    const detail = error instanceof Error ? sanitize(error.message, call.apiKey) : "network error";
    throw new LlmError("network", `Could not reach ${call.provider.name}: ${detail}`);
  }
  if (!response.ok) {
    const detail = providerErrorMessage(await response.text(), call.apiKey);
    throw new LlmError(
      "http",
      `${call.provider.name} returned HTTP ${response.status}: ${detail}`,
      response.status,
    );
  }
  return response;
}

export async function readJsonBody(response: Response, providerName: string): Promise<unknown> {
  const parsed = parseJson(await response.text());
  if (parsed === null) {
    throw new LlmError("bad_response", `${providerName} returned a non-JSON response.`);
  }
  return parsed;
}
