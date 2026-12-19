import { useState } from "react";
import { AccountConfigFields, AccountSignInFields } from "./AccountFields";
import { accountStatusLabel } from "./accountState";
import { useAccount } from "./useAccount";

/** Settings → Account & sync (M5): honest states, artifacts-only sync, keys never synced. */
export function AccountPanel() {
  const account = useAccount();
  const [url, setUrl] = useState(account.config?.url ?? "");
  const [anonKey, setAnonKey] = useState(account.config?.anonKey ?? "");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const { status, busy, message } = account;
  const signedIn = status.kind === "signed-in";
  const canSignIn = status.kind === "signed-out" || status.kind === "link-sent";

  return (
    <fieldset className="settings-group settings-card" data-testid="account-settings">
      <legend>Account &amp; sync</legend>
      <p className="settings-card-summary" data-testid="account-status">
        {accountStatusLabel(status)}
      </p>
      <p className="settings-card-summary">
        Sync moves your scenes/conversations only. API keys stay on this device and are never synced
        or logged.
      </p>
      {message !== null && (
        <p
          className={`settings-test-result ${message.tone === "ok" ? "settings-test-ok" : "settings-test-failed"}`}
          data-testid="account-message"
          role="status"
        >
          {message.text}
        </p>
      )}
      {!signedIn && (
        <AccountConfigFields
          account={account}
          url={url}
          anonKey={anonKey}
          setUrl={setUrl}
          setAnonKey={setAnonKey}
        />
      )}
      {canSignIn && (
        <AccountSignInFields
          account={account}
          email={email}
          code={code}
          setEmail={setEmail}
          setCode={setCode}
        />
      )}
      {signedIn && (
        <div className="settings-row">
          <button
            type="button"
            data-testid="account-sync"
            disabled={busy}
            onClick={() => void account.syncNow()}
          >
            Sync artifacts now
          </button>
          <button
            type="button"
            data-testid="account-sign-out"
            disabled={busy}
            onClick={() => void account.signOut()}
          >
            Sign out
          </button>
        </div>
      )}
    </fieldset>
  );
}
