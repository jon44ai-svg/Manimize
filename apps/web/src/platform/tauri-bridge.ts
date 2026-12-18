/**
 * Typed wrappers over the Rust commands in `apps/desktop/src-tauri`
 * (`keychain_set/get/delete`, `http_request`). IPC results arrive as
 * `unknown` and are validated field by field — no casts — so a Rust/TS
 * contract drift surfaces as a clear error here, not as undefined
 * behaviour in the provider clients. Error messages never include
 * secrets, headers, or bodies.
 */
import type { TauriInternals } from "./detect.js";

export interface HttpRequestArgs {
  readonly method: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | null;
  readonly timeoutMs: number | null;
}

export interface HttpResponseData {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function parseHeaders(value: unknown): Readonly<Record<string, string>> {
  if (!isRecord(value)) {
    throw new Error("http_request returned malformed headers");
  }
  const headers: Record<string, string> = {};
  for (const [name, headerValue] of Object.entries(value)) {
    if (typeof headerValue !== "string") {
      throw new Error("http_request returned malformed headers");
    }
    headers[name] = headerValue;
  }
  return headers;
}

function parseHttpResponse(value: unknown): HttpResponseData {
  if (!isRecord(value)) {
    throw new Error("http_request returned a malformed response");
  }
  const status: unknown = value["status"];
  const body: unknown = value["body"];
  if (typeof status !== "number" || typeof body !== "string") {
    throw new Error("http_request returned a malformed response");
  }
  return { status, headers: parseHeaders(value["headers"]), body };
}

/**
 * Invoke, normalizing rejections to `Error`: Rust commands reject with
 * a plain string (a static, secret-free category by construction).
 */
async function invokeCommand(
  internals: TauriInternals,
  command: string,
  args: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  try {
    return await internals.invoke(command, args);
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error(typeof error === "string" ? error : `${command} failed`, { cause: error });
  }
}

export async function invokeHttpRequest(
  internals: TauriInternals,
  args: HttpRequestArgs,
): Promise<HttpResponseData> {
  const result = await invokeCommand(internals, "http_request", { ...args });
  return parseHttpResponse(result);
}

export interface KeychainStore {
  /** False on web: get returns null and set/delete are no-ops. */
  readonly available: boolean;
  get(service: string, account: string): Promise<string | null>;
  set(service: string, account: string, secret: string): Promise<void>;
  delete(service: string, account: string): Promise<void>;
}

const WEB_KEYCHAIN_STORE: KeychainStore = {
  available: false,
  get: () => Promise.resolve(null),
  set: () => Promise.resolve(),
  delete: () => Promise.resolve(),
};

/**
 * OS keychain via Rust when in Tauri; on web an explicitly flagged
 * no-op store, so callers fall back to session/remembered storage
 * instead of believing a key was persisted. Keys are never synced.
 */
export function createKeychainStore(internals: TauriInternals | null): KeychainStore {
  if (internals === null) {
    return WEB_KEYCHAIN_STORE;
  }
  return {
    available: true,
    get: async (service, account) => {
      const result = await invokeCommand(internals, "keychain_get", { service, account });
      if (result === null || typeof result === "string") {
        return result;
      }
      throw new Error("keychain_get returned a malformed result");
    },
    set: async (service, account, secret) => {
      await invokeCommand(internals, "keychain_set", { service, account, secret });
    },
    delete: async (service, account) => {
      await invokeCommand(internals, "keychain_delete", { service, account });
    },
  };
}
