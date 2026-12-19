import { useEffect, useMemo, useState } from "react";
import { platformFetch } from "../platform/index";
import { createAccountActions } from "./accountActions";
import {
  accountErrorText,
  completeMagicLinkRedirect,
  initialAccountStatus,
  type AccountController,
  type AccountMessage,
  type AccountStatus,
} from "./accountState";
import { createMockBackend } from "./mockBackend";
import { accountStores } from "./stores";
import { createSupabaseBackend } from "./supabaseClient";
import type { AccountBackend, SupabaseConfig } from "./types";

/**
 * Account state machine: not-configured → signed-out → link-sent →
 * signed-in (or local demo). Sync moves artifacts only; BYOK keys are
 * never read here. All failures surface as an honest message.
 */
export function useAccount(): AccountController {
  const [config, setConfig] = useState<SupabaseConfig | null>(() => accountStores.loadConfig());
  const [demo, setDemo] = useState<boolean>(() => accountStores.loadDemoMode());
  const [status, setStatus] = useState<AccountStatus>(() => initialAccountStatus(config, demo));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<AccountMessage | null>(null);
  const [mockBackend] = useState(createMockBackend);

  const backend: AccountBackend | null = useMemo(() => {
    if (demo) return mockBackend;
    return config === null ? null : createSupabaseBackend(config, platformFetch);
  }, [config, demo, mockBackend]);

  const run = async (work: () => Promise<string>): Promise<void> => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ tone: "ok", text: await work() });
    } catch (error) {
      setMessage({ tone: "error", text: accountErrorText(error) });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (backend === null || demo) return;
    let cancelled = false;
    void completeMagicLinkRedirect(backend)
      .then((session) => {
        if (cancelled || session === null) return;
        setStatus({ kind: "signed-in", session, demo: false });
        setMessage({ tone: "ok", text: `Signed in as ${session.email}.` });
      })
      .catch((error: unknown) => {
        if (!cancelled) setMessage({ tone: "error", text: accountErrorText(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [backend, demo]);

  const actions = createAccountActions({
    backend,
    config,
    demo,
    status,
    setConfig,
    setDemo,
    setStatus,
    setMessage,
    run,
  });
  return { status, config, busy, message, ...actions };
}
