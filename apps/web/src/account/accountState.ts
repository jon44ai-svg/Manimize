import { accountStores } from "./stores";
import type { AccountBackend, AccountSession, SupabaseConfig } from "./types";

/** Account state machine shapes: not-configured → signed-out → link-sent → signed-in. */

export type AccountStatus =
  | { readonly kind: "not-configured" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "link-sent"; readonly email: string }
  | { readonly kind: "signed-in"; readonly session: AccountSession; readonly demo: boolean };

export interface AccountMessage {
  readonly tone: "ok" | "error";
  readonly text: string;
}

export interface AccountController {
  readonly status: AccountStatus;
  readonly config: SupabaseConfig | null;
  readonly busy: boolean;
  readonly message: AccountMessage | null;
  saveConfig(url: string, anonKey: string): void;
  clearConfig(): void;
  startDemo(): void;
  sendMagicLink(email: string): Promise<void>;
  verifyOtp(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  syncNow(): Promise<void>;
}

export function initialAccountStatus(config: SupabaseConfig | null, demo: boolean): AccountStatus {
  const session = accountStores.loadSession();
  if (session !== null && (demo || config !== null)) {
    return { kind: "signed-in", session, demo };
  }
  return config === null && !demo ? { kind: "not-configured" } : { kind: "signed-out" };
}

export function accountErrorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export function accountStatusLabel(status: AccountStatus): string {
  switch (status.kind) {
    case "not-configured":
      return "Not configured — no Supabase project on this device yet.";
    case "signed-out":
      return "Configured, signed out.";
    case "link-sent":
      return `Magic link sent to ${status.email} — open it or enter the email code.`;
    case "signed-in":
      return status.demo
        ? "Local demo (no server; nothing leaves this device)."
        : `Signed in as ${status.session.email}.`;
  }
}

/** Complete a magic-link landing (#access_token=…); clears the hash. */
export async function completeMagicLinkRedirect(
  backend: AccountBackend,
): Promise<AccountSession | null> {
  if (!window.location.hash.includes("access_token")) return null;
  const session = await backend.sessionFromRedirect(window.location.hash);
  if (session === null) return null;
  accountStores.saveSession(session);
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return session;
}
