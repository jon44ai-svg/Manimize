/** M5 account/sync tunables (config, not magic literals in logic). */

export const ACCOUNT_STORAGE_KEYS = {
  supabaseConfig: "manimize.supabaseConfig.v1",
  session: "manimize.accountSession.v1",
  tombstones: "manimize.artifactTombstones.v1",
  demoMode: "manimize.accountDemo.v1",
} as const;

/** Supabase Auth (GoTrue) + PostgREST paths, relative to the project URL. */
export const SUPABASE_PATHS = {
  otp: "/auth/v1/otp",
  verify: "/auth/v1/verify",
  token: "/auth/v1/token",
  logout: "/auth/v1/logout",
  user: "/auth/v1/user",
  artifacts: "/rest/v1/artifacts",
} as const;

export const ARTIFACTS_TABLE = "artifacts";
export const ARTIFACT_KIND_PROJECT = "project";
export const ACCOUNT_REQUEST_TIMEOUT_MS = 20_000;
/** Refresh the access token when it expires within this window. */
export const SESSION_REFRESH_SKEW_MS = 60_000;
export const OTP_CODE_MIN_LENGTH = 6;
export const OTP_CODE_MAX_LENGTH = 10;
/** Demo-mode identity; never a real account, nothing leaves the device. */
export const DEMO_EMAIL = "demo@local.invalid";
export const DEMO_USER_ID = "demo-local-user";
/** The only OTP code the local mock backend accepts (tests/demo). */
export const DEMO_OTP_CODE = "123456";
export const DEMO_SESSION_TTL_MS = 3_600_000;
/** Field names that must never appear in a sync payload (BYOK guard). */
export const FORBIDDEN_SYNC_FIELDS: readonly string[] = [
  "apikey",
  "api_key",
  "access_token",
  "refresh_token",
  "anonkey",
  "anon_key",
  "authorization",
  "password",
  "secret",
  "rememberedkeys",
  "sessionkeys",
];
