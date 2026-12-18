/**
 * `FetchFn` adapter: Rust `http_request` in Tauri, global fetch on web.
 *
 * Streaming limitation: the Rust path buffers the whole response, so
 * the returned `Response` body is already complete. A provider client
 * reading it incrementally (SSE `onTextDelta`) receives the full text
 * in one chunk at the end, not token by token. Web fetch streams
 * normally. True streaming over IPC is future work.
 *
 * Abort limitation: aborting unblocks the caller immediately, but the
 * Rust request itself runs to completion or its timeout — IPC has no
 * cancellation channel here.
 */
import type { FetchFn } from "@manimize/llm";
import type { TauriInternals } from "./detect.js";
import { invokeHttpRequest } from "./tauri-bridge.js";
import type { HttpResponseData } from "./tauri-bridge.js";

function normalizeHeaders(headers: HeadersInit | undefined): Record<string, string> {
  const normalized: Record<string, string> = {};
  new Headers(headers).forEach((value, name) => {
    normalized[name] = value;
  });
  return normalized;
}

function normalizeBody(body: BodyInit | null | undefined): string | null {
  if (body === null || body === undefined) {
    return null;
  }
  if (typeof body === "string") {
    return body;
  }
  if (body instanceof URLSearchParams) {
    return body.toString();
  }
  // Provider calls send JSON text; binary/form bodies would need a
  // base64 IPC contract that does not exist yet.
  throw new TypeError("platformFetch (Tauri) supports only string request bodies");
}

function toResponse(data: HttpResponseData): Response {
  if (data.status < 200 || data.status > 599) {
    throw new Error(`http_request returned an unusable status: ${data.status}`);
  }
  // The Response constructor rejects a body on null-body statuses.
  const nullBody = data.status === 204 || data.status === 205 || data.status === 304;
  return new Response(nullBody ? null : data.body, {
    status: data.status,
    headers: { ...data.headers },
  });
}

function abortReason(signal: AbortSignal): unknown {
  // `reason` is unknown-typed in lib.dom; rethrowing it preserves the
  // caller's abort error (usually a DOMException named AbortError).
  return signal.reason;
}

async function raceAbort<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) {
    return work;
  }
  if (signal.aborted) {
    throw abortReason(signal);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      reject(abortReason(signal));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/**
 * Build the fetch function for one environment. `internals` null means
 * web: delegate to `webFetch` untouched (streaming, CORS and all).
 */
export function createPlatformFetch(internals: TauriInternals | null, webFetch: FetchFn): FetchFn {
  if (internals === null) {
    return webFetch;
  }
  return async (input, init) => {
    if (init.signal?.aborted === true) {
      throw abortReason(init.signal);
    }
    const data = await raceAbort(
      invokeHttpRequest(internals, {
        method: init.method ?? "GET",
        url: input,
        headers: normalizeHeaders(init.headers),
        body: normalizeBody(init.body),
        timeoutMs: null,
      }),
      init.signal ?? undefined,
    );
    return toResponse(data);
  };
}
