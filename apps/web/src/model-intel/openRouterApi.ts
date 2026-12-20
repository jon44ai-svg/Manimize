import {
  CATALOG_FETCH_TIMEOUT_MS,
  ENDPOINTS_FETCH_TIMEOUT_MS,
  OPENROUTER_API_BASE,
} from "./config";
import { parseCatalog, parseEndpoints } from "./openRouterParse";
import type { CatalogModel, UpstreamEndpoint } from "./types";

/** OpenRouter catalog/endpoints fetch (parsing in openRouterParse.ts). */

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

async function getJson(
  fetchFn: FetchLike,
  url: string,
  apiKey: string | null,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await fetchFn(url, {
    method: "GET",
    headers: apiKey === null ? {} : { authorization: `Bearer ${apiKey}` },
    signal,
  });
  if (!response.ok) throw new Error(`OpenRouter returned HTTP ${response.status}.`);
  const parsed: unknown = await response.json();
  return parsed;
}

export async function fetchOpenRouterCatalog(
  fetchFn: FetchLike,
  apiKey: string | null,
  signal: AbortSignal = AbortSignal.timeout(CATALOG_FETCH_TIMEOUT_MS),
): Promise<readonly CatalogModel[]> {
  return parseCatalog(await getJson(fetchFn, `${OPENROUTER_API_BASE}/models`, apiKey, signal));
}

/** Model ids are author/slug; variant suffixes (:free) ride the slug. */
function endpointsUrl(modelId: string): string | null {
  const slash = modelId.indexOf("/");
  if (slash <= 0 || slash === modelId.length - 1) return null;
  const author = encodeURIComponent(modelId.slice(0, slash));
  const slug = encodeURIComponent(modelId.slice(slash + 1));
  return `${OPENROUTER_API_BASE}/models/${author}/${slug}/endpoints`;
}

export async function fetchUpstreamEndpoints(
  fetchFn: FetchLike,
  modelId: string,
  apiKey: string | null,
  signal: AbortSignal = AbortSignal.timeout(ENDPOINTS_FETCH_TIMEOUT_MS),
): Promise<readonly UpstreamEndpoint[]> {
  const url = endpointsUrl(modelId);
  if (url === null) throw new Error("Model id is not author/slug — no endpoints list.");
  return parseEndpoints(await getJson(fetchFn, url, apiKey, signal));
}
