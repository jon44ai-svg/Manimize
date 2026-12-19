import { SESSION_REFRESH_SKEW_MS } from "./config";
import { demoSession } from "./mockBackend";
import { accountStores, validateSupabaseConfig } from "./stores";
import { appSyncDeps, syncWithFreshSession } from "./sync";
import type { AccountMessage, AccountStatus } from "./accountState";
import type { AccountBackend, SupabaseConfig } from "./types";

/** Account actions over injected state setters (keeps useAccount small). */

export interface AccountActionDeps {
  readonly backend: AccountBackend | null;
  readonly config: SupabaseConfig | null;
  readonly demo: boolean;
  readonly status: AccountStatus;
  readonly setConfig: (config: SupabaseConfig | null) => void;
  readonly setDemo: (demo: boolean) => void;
  readonly setStatus: (status: AccountStatus) => void;
  readonly setMessage: (message: AccountMessage | null) => void;
  readonly run: (work: () => Promise<string>) => Promise<void>;
}

export interface AccountActions {
  saveConfig(url: string, anonKey: string): void;
  clearConfig(): void;
  startDemo(): void;
  sendMagicLink(email: string): Promise<void>;
  verifyOtp(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  syncNow(): Promise<void>;
}

export function createAccountActions(deps: AccountActionDeps): AccountActions {
  const { backend, config, demo, status, setConfig, setDemo, setStatus, setMessage, run } = deps;
  return {
    saveConfig(url, anonKey) {
      const validated = validateSupabaseConfig(url, anonKey);
      if ("error" in validated) {
        setMessage({ tone: "error", text: validated.error });
        return;
      }
      accountStores.saveConfig(validated.config);
      accountStores.saveDemoMode(false);
      setDemo(false);
      setConfig(validated.config);
      setStatus({ kind: "signed-out" });
      setMessage({ tone: "ok", text: "Supabase config saved on this device. Sign in below." });
    },
    clearConfig() {
      accountStores.clearConfig();
      accountStores.clearSession();
      accountStores.saveDemoMode(false);
      setDemo(false);
      setConfig(null);
      setStatus({ kind: "not-configured" });
      setMessage({ tone: "ok", text: "Account config removed from this device." });
    },
    startDemo() {
      const session = demoSession();
      accountStores.saveDemoMode(true);
      accountStores.saveSession(session);
      setDemo(true);
      setStatus({ kind: "signed-in", session, demo: true });
      setMessage({ tone: "ok", text: "Local demo: no server, nothing leaves this device." });
    },
    sendMagicLink: (email) =>
      run(async () => {
        if (backend === null) throw new Error("Configure Supabase first.");
        await backend.sendMagicLink(email.trim(), window.location.href.split("#")[0] ?? "");
        setStatus({ kind: "link-sent", email: email.trim() });
        return `Magic link sent to ${email.trim()}. Open it, or enter the email code below.`;
      }),
    verifyOtp: (email, code) =>
      run(async () => {
        if (backend === null) throw new Error("Configure Supabase first.");
        const session = await backend.verifyOtp(email.trim(), code.trim());
        accountStores.saveSession(session);
        setStatus({ kind: "signed-in", session, demo });
        return `Signed in as ${session.email}.`;
      }),
    signOut: () =>
      run(async () => {
        if (status.kind === "signed-in" && backend !== null && !demo) {
          await backend.signOut(status.session).catch(() => undefined);
        }
        accountStores.clearSession();
        accountStores.saveDemoMode(false);
        setDemo(false);
        setStatus(config === null ? { kind: "not-configured" } : { kind: "signed-out" });
        return "Signed out. Artifacts stay on this device; API keys were never synced.";
      }),
    syncNow: () =>
      run(async () => {
        if (status.kind !== "signed-in" || backend === null) throw new Error("Sign in first.");
        const { session, report } = await syncWithFreshSession(
          appSyncDeps(backend),
          status.session,
          demo,
          SESSION_REFRESH_SKEW_MS,
        );
        accountStores.saveSession(session);
        setStatus({ kind: "signed-in", session, demo });
        return `Sync done: pushed ${report.pushed}, pulled ${report.pulled}, deleted ${report.deletedLocally}, unchanged ${report.unchanged}.`;
      }),
  };
}
