import { defaultLocalBackend } from "../storage/backends";
import { isRecord, parseJson, stringField } from "../storage/guards";
import type { StorageLike } from "../storage/types";
import { ACCOUNT_STORAGE_KEYS } from "./config";
import type { AccountSession, SupabaseConfig } from "./types";

/**
 * Local persistence for account config/session/tombstones. Everything
 * here stays on this device: the Supabase anon key (public by design,
 * RLS is the guard) and session tokens are never synced or logged.
 * BYOK provider keys are not read or written by this module at all.
 */

function stripTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

/** Validate user-entered config; null + reason instead of a throw. */
export function validateSupabaseConfig(
  rawUrl: string,
  rawAnonKey: string,
): { readonly config: SupabaseConfig } | { readonly error: string } {
  const anonKey = rawAnonKey.trim();
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { error: "Project URL is not a valid URL (expected https://<ref>.supabase.co)." };
  }
  const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(isLocalhost && parsed.protocol === "http:")) {
    return { error: "Project URL must use https (http is allowed only for localhost)." };
  }
  if (anonKey.length === 0) return { error: "Anon (public) key is empty." };
  return { config: { url: stripTrailingSlash(parsed.origin + parsed.pathname), anonKey } };
}

export interface AccountStores {
  loadConfig(): SupabaseConfig | null;
  saveConfig(config: SupabaseConfig): void;
  clearConfig(): void;
  loadSession(): AccountSession | null;
  saveSession(session: AccountSession): void;
  clearSession(): void;
  loadTombstones(): Readonly<Record<string, string>>;
  recordTombstone(artifactId: string, deletedAtIso: string): void;
  clearTombstone(artifactId: string): void;
  loadDemoMode(): boolean;
  saveDemoMode(enabled: boolean): void;
}

function parseConfig(value: unknown): SupabaseConfig | null {
  if (!isRecord(value)) return null;
  const url = stringField(value, "url");
  const anonKey = stringField(value, "anonKey");
  if (url === null || anonKey === null) return null;
  const validated = validateSupabaseConfig(url, anonKey);
  return "config" in validated ? validated.config : null;
}

function parseSession(value: unknown): AccountSession | null {
  if (!isRecord(value)) return null;
  const accessToken = stringField(value, "accessToken");
  const refreshToken = stringField(value, "refreshToken");
  const userId = stringField(value, "userId");
  const email = stringField(value, "email");
  const expiresAtMs = value["expiresAtMs"];
  if (accessToken === null || refreshToken === null || userId === null || email === null) {
    return null;
  }
  if (typeof expiresAtMs !== "number" || !Number.isFinite(expiresAtMs)) return null;
  return { accessToken, refreshToken, expiresAtMs, userId, email };
}

function parseTombstones(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const out: Record<string, string> = {};
  for (const [id, at] of Object.entries(value)) {
    if (typeof at === "string" && !Number.isNaN(Date.parse(at))) out[id] = at;
  }
  return out;
}

export function createAccountStores(backend: StorageLike): AccountStores {
  const read = (key: string): unknown => parseJson(backend.getItem(key));
  const write = (key: string, value: unknown): void => backend.setItem(key, JSON.stringify(value));
  return {
    loadConfig: () => parseConfig(read(ACCOUNT_STORAGE_KEYS.supabaseConfig)),
    saveConfig: (config) => write(ACCOUNT_STORAGE_KEYS.supabaseConfig, config),
    clearConfig: () => backend.removeItem(ACCOUNT_STORAGE_KEYS.supabaseConfig),
    loadSession: () => parseSession(read(ACCOUNT_STORAGE_KEYS.session)),
    saveSession: (session) => write(ACCOUNT_STORAGE_KEYS.session, session),
    clearSession: () => backend.removeItem(ACCOUNT_STORAGE_KEYS.session),
    loadTombstones: () => parseTombstones(read(ACCOUNT_STORAGE_KEYS.tombstones)),
    recordTombstone: (artifactId, deletedAtIso) => {
      const tombstones = { ...parseTombstones(read(ACCOUNT_STORAGE_KEYS.tombstones)) };
      tombstones[artifactId] = deletedAtIso;
      write(ACCOUNT_STORAGE_KEYS.tombstones, tombstones);
    },
    clearTombstone: (artifactId) => {
      const tombstones = { ...parseTombstones(read(ACCOUNT_STORAGE_KEYS.tombstones)) };
      delete tombstones[artifactId];
      write(ACCOUNT_STORAGE_KEYS.tombstones, tombstones);
    },
    loadDemoMode: () => read(ACCOUNT_STORAGE_KEYS.demoMode) === true,
    saveDemoMode: (enabled) => write(ACCOUNT_STORAGE_KEYS.demoMode, enabled),
  };
}

/** App-wide stores over localStorage (memory fallback off-browser). */
export const accountStores: AccountStores = createAccountStores(defaultLocalBackend());
