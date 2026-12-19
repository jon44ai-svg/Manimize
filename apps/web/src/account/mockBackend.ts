import { DEMO_EMAIL, DEMO_OTP_CODE, DEMO_SESSION_TTL_MS, DEMO_USER_ID } from "./config";
import {
  AccountError,
  type AccountBackend,
  type AccountSession,
  type ArtifactRecord,
} from "./types";

/**
 * Local/mock backend: same port as Supabase, zero network. Used by
 * tests and by the explicit "local demo" mode when no Supabase project
 * is configured. It is honest about what it is — the UI labels it demo
 * and nothing leaves the device.
 */

export interface MockBackend extends AccountBackend {
  /** Remote rows as the mock server holds them (test inspection). */
  readonly remoteRows: () => readonly ArtifactRecord[];
}

export function createMockBackend(now: () => number = () => Date.now()): MockBackend {
  const rows = new Map<string, ArtifactRecord>();
  const session = (email: string): AccountSession => ({
    accessToken: "demo-access-token",
    refreshToken: "demo-refresh-token",
    expiresAtMs: now() + DEMO_SESSION_TTL_MS,
    userId: DEMO_USER_ID,
    email,
  });
  return {
    sendMagicLink: () => Promise.resolve(),
    verifyOtp: (email, code) =>
      code === DEMO_OTP_CODE
        ? Promise.resolve(session(email))
        : Promise.reject(
            new AccountError("rejected", "That code is not valid (demo code: 123456)."),
          ),
    sessionFromRedirect: () => Promise.resolve(null),
    refresh: (current) => Promise.resolve(session(current.email)),
    signOut: () => Promise.resolve(),
    pullArtifacts: () => Promise.resolve([...rows.values()].map((row) => structuredClone(row))),
    pushArtifacts: (_session, records) => {
      for (const record of records) rows.set(record.artifactId, structuredClone(record));
      return Promise.resolve();
    },
    remoteRows: () => [...rows.values()],
  };
}

/** Demo session for the one-tap local demo (no email round-trip). */
export function demoSession(now: () => number = () => Date.now()): AccountSession {
  return {
    accessToken: "demo-access-token",
    refreshToken: "demo-refresh-token",
    expiresAtMs: now() + DEMO_SESSION_TTL_MS,
    userId: DEMO_USER_ID,
    email: DEMO_EMAIL,
  };
}
