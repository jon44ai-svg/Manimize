import type { FetchFn } from "@manimize/llm";
import { ACCOUNT_REQUEST_TIMEOUT_MS, SUPABASE_PATHS } from "./config";
import { parseArtifactRow, parseSessionBody, supabaseErrorMessage } from "./supabaseParse";
import {
  AccountError,
  type AccountBackend,
  type ArtifactRecord,
  type SupabaseConfig,
} from "./types";

/**
 * Supabase adapter over plain fetch: Auth (GoTrue) magic-link/OTP +
 * PostgREST artifact rows. No SDK dependency; the fetch function is
 * injected (platformFetch in the app, a mock in tests). Tokens and the
 * anon key go only to the configured Supabase URL and are never logged.
 * BYOK provider keys are unknown to this module.
 */

interface RequestSpec {
  readonly method: "GET" | "POST";
  readonly path: string;
  readonly accessToken: string | null;
  readonly body: unknown;
  readonly prefer: string | null;
}

export function createSupabaseBackend(
  config: SupabaseConfig,
  fetchFn: FetchFn,
  now: () => number = () => Date.now(),
): AccountBackend {
  async function request(spec: RequestSpec): Promise<unknown> {
    const headers: Record<string, string> = {
      apikey: config.anonKey,
      Authorization: `Bearer ${spec.accessToken ?? config.anonKey}`,
      "Content-Type": "application/json",
    };
    if (spec.prefer !== null) headers["Prefer"] = spec.prefer;
    let response: Response;
    try {
      response = await fetchFn(`${config.url}${spec.path}`, {
        method: spec.method,
        headers,
        body: spec.body === null ? null : JSON.stringify(spec.body),
        signal: AbortSignal.timeout(ACCOUNT_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new AccountError("network", "Could not reach Supabase. Check the URL and connection.");
    }
    const text = await response.text().catch(() => "");
    let body: unknown = null;
    try {
      body = text.length > 0 ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!response.ok)
      throw new AccountError("rejected", supabaseErrorMessage(body, response.status));
    return body;
  }

  const authPost = (path: string, body: unknown, accessToken: string | null = null) =>
    request({ method: "POST", path, accessToken, body, prefer: null });

  return {
    async sendMagicLink(email, redirectTo) {
      const path = `${SUPABASE_PATHS.otp}?redirect_to=${encodeURIComponent(redirectTo)}`;
      await authPost(path, { email, create_user: true });
    },
    async verifyOtp(email, code) {
      const body = await authPost(SUPABASE_PATHS.verify, { type: "email", email, token: code });
      return parseSessionBody(body, now());
    },
    async sessionFromRedirect(hash) {
      const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      if (accessToken === null || refreshToken === null) return null;
      const user = await request({
        method: "GET",
        path: SUPABASE_PATHS.user,
        accessToken,
        body: null,
        prefer: null,
      });
      const expiresIn = Number(params.get("expires_in") ?? "0");
      return parseSessionBody(
        {
          access_token: accessToken,
          refresh_token: refreshToken,
          expires_in: Number.isFinite(expiresIn) ? expiresIn : 0,
          user,
        },
        now(),
      );
    },
    async refresh(session) {
      const body = await authPost(`${SUPABASE_PATHS.token}?grant_type=refresh_token`, {
        refresh_token: session.refreshToken,
      });
      return parseSessionBody(body, now());
    },
    async signOut(session) {
      await authPost(SUPABASE_PATHS.logout, {}, session.accessToken);
    },
    async pullArtifacts(session) {
      const path = `${SUPABASE_PATHS.artifacts}?select=artifact_id,kind,updated_at,deleted_at,payload`;
      const body = await request({
        method: "GET",
        path,
        accessToken: session.accessToken,
        body: null,
        prefer: null,
      });
      if (!Array.isArray(body)) {
        throw new AccountError("invalid-response", "Artifact list was not an array.");
      }
      const records: ArtifactRecord[] = [];
      for (const row of body) {
        const record = parseArtifactRow(row);
        if (record !== null) records.push(record);
      }
      return records;
    },
    async pushArtifacts(session, records) {
      const rows = records.map((record) => ({
        user_id: session.userId,
        artifact_id: record.artifactId,
        kind: record.kind,
        updated_at: record.updatedAt,
        deleted_at: record.deletedAt,
        payload: record.payload,
      }));
      await request({
        method: "POST",
        path: SUPABASE_PATHS.artifacts,
        accessToken: session.accessToken,
        body: rows,
        prefer: "resolution=merge-duplicates,return=minimal",
      });
    },
  };
}
