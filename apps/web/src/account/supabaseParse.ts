import { isRecord, stringField } from "../storage/guards";
import { parseArtifactPayload } from "./artifacts";
import { ARTIFACT_KIND_PROJECT } from "./config";
import { AccountError, type AccountSession, type ArtifactRecord } from "./types";

/** Response parsing for the Supabase adapter; untrusted JSON in, typed out. */

const MS_PER_SECOND = 1_000;

export function supabaseErrorMessage(body: unknown, status: number): string {
  if (isRecord(body)) {
    const message =
      stringField(body, "msg") ??
      stringField(body, "message") ??
      stringField(body, "error_description") ??
      stringField(body, "error");
    if (message !== null) return message;
  }
  return `Supabase request failed (HTTP ${status}).`;
}

export function parseSessionBody(body: unknown, nowMs: number): AccountSession {
  if (!isRecord(body)) {
    throw new AccountError("invalid-response", "Sign-in response was not an object.");
  }
  const accessToken = stringField(body, "access_token");
  const refreshToken = stringField(body, "refresh_token");
  const user = body["user"];
  const userId = isRecord(user) ? stringField(user, "id") : null;
  const email = isRecord(user) ? stringField(user, "email") : null;
  if (accessToken === null || refreshToken === null || userId === null || email === null) {
    throw new AccountError("invalid-response", "Sign-in response missed token or user fields.");
  }
  const expiresAt = body["expires_at"];
  const expiresIn = body["expires_in"];
  const expiresAtMs =
    typeof expiresAt === "number"
      ? expiresAt * MS_PER_SECOND
      : typeof expiresIn === "number"
        ? nowMs + expiresIn * MS_PER_SECOND
        : nowMs;
  return { accessToken, refreshToken, expiresAtMs, userId, email };
}

export function parseArtifactRow(row: unknown): ArtifactRecord | null {
  if (!isRecord(row)) return null;
  const artifactId = stringField(row, "artifact_id");
  const kind = stringField(row, "kind");
  const updatedAt = stringField(row, "updated_at");
  const deletedAt = stringField(row, "deleted_at");
  if (artifactId === null || kind !== ARTIFACT_KIND_PROJECT || updatedAt === null) return null;
  if (deletedAt !== null) {
    return { artifactId, kind: ARTIFACT_KIND_PROJECT, updatedAt, deletedAt, payload: null };
  }
  const payload = parseArtifactPayload(row["payload"]);
  if (payload === null) return null;
  return { artifactId, kind: ARTIFACT_KIND_PROJECT, updatedAt, deletedAt: null, payload };
}
