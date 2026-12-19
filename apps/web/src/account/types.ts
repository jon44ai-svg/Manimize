import type { ChatProject } from "../storage/types";

/**
 * M5 account + artifact-sync contract. Sync carries artifacts only
 * (chat projects: scenes/conversations). BYOK API keys are absent from
 * every type here by construction — they live in the per-device key
 * store and are never synced or logged.
 */

/** User-entered Supabase project config, stored only on this device. */
export interface SupabaseConfig {
  readonly url: string;
  readonly anonKey: string;
}

/** Signed-in session. Tokens are stored only on this device. */
export interface AccountSession {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** Epoch milliseconds when the access token expires. */
  readonly expiresAtMs: number;
  readonly userId: string;
  readonly email: string;
}

/**
 * One syncable artifact. `payload` is null exactly for a tombstone
 * (deletedAt set): deletions propagate instead of resurrecting.
 */
export interface ArtifactRecord {
  readonly artifactId: string;
  readonly kind: "project";
  /** ISO-8601; last-write-wins compares this. */
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly payload: ChatProject | null;
}

export interface SyncReport {
  readonly pushed: number;
  readonly pulled: number;
  readonly deletedLocally: number;
  readonly unchanged: number;
}

/** Backend port: real Supabase adapter and local mock both implement it. */
export interface AccountBackend {
  sendMagicLink(email: string, redirectTo: string): Promise<void>;
  verifyOtp(email: string, code: string): Promise<AccountSession>;
  /** Complete a magic-link redirect (`#access_token=…`); null if absent. */
  sessionFromRedirect(hash: string): Promise<AccountSession | null>;
  refresh(session: AccountSession): Promise<AccountSession>;
  signOut(session: AccountSession): Promise<void>;
  pullArtifacts(session: AccountSession): Promise<ArtifactRecord[]>;
  pushArtifacts(session: AccountSession, records: readonly ArtifactRecord[]): Promise<void>;
}

export type AccountErrorKind = "network" | "rejected" | "invalid-response" | "invalid-input";

export class AccountError extends Error {
  readonly kind: AccountErrorKind;
  constructor(kind: AccountErrorKind, message: string) {
    super(message);
    this.name = "AccountError";
    this.kind = kind;
  }
}
