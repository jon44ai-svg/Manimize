import type { AccountController } from "./accountState";
import { OTP_CODE_MIN_LENGTH } from "./config";

/** Account panel sub-forms: Supabase config, then magic-link/OTP sign-in. */

export interface ConfigFieldsProps {
  readonly account: AccountController;
  readonly url: string;
  readonly anonKey: string;
  readonly setUrl: (value: string) => void;
  readonly setAnonKey: (value: string) => void;
}

export function AccountConfigFields({
  account,
  url,
  anonKey,
  setUrl,
  setAnonKey,
}: ConfigFieldsProps) {
  return (
    <>
      <label className="settings-field">
        <span>Supabase project URL</span>
        <input
          data-testid="account-supabase-url"
          value={url}
          placeholder="https://your-project.supabase.co"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setUrl(event.target.value)}
        />
      </label>
      <label className="settings-field">
        <span>Supabase anon (public) key</span>
        <input
          data-testid="account-supabase-anon-key"
          value={anonKey}
          type="password"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setAnonKey(event.target.value)}
        />
      </label>
      <div className="settings-row">
        <button
          type="button"
          data-testid="account-save-config"
          disabled={account.busy}
          onClick={() => account.saveConfig(url, anonKey)}
        >
          Save config on this device
        </button>
        {account.config !== null && (
          <button type="button" data-testid="account-clear-config" onClick={account.clearConfig}>
            Remove config
          </button>
        )}
        {account.status.kind === "not-configured" && (
          <button type="button" data-testid="account-demo" onClick={account.startDemo}>
            Try local demo (no server)
          </button>
        )}
      </div>
    </>
  );
}

export interface SignInFieldsProps {
  readonly account: AccountController;
  readonly email: string;
  readonly code: string;
  readonly setEmail: (value: string) => void;
  readonly setCode: (value: string) => void;
}

export function AccountSignInFields({
  account,
  email,
  code,
  setEmail,
  setCode,
}: SignInFieldsProps) {
  const emailReady = email.trim().length > 0;
  return (
    <>
      <label className="settings-field">
        <span>Email for magic link</span>
        <input
          data-testid="account-email"
          value={email}
          type="email"
          autoComplete="email"
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <div className="settings-row">
        <button
          type="button"
          data-testid="account-send-link"
          disabled={account.busy || !emailReady}
          onClick={() => void account.sendMagicLink(email)}
        >
          Email me a magic link
        </button>
      </div>
      <label className="settings-field">
        <span>…or enter the code from that email</span>
        <input
          data-testid="account-otp-code"
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <div className="settings-row">
        <button
          type="button"
          data-testid="account-verify-otp"
          disabled={account.busy || !emailReady || code.trim().length < OTP_CODE_MIN_LENGTH}
          onClick={() => void account.verifyOtp(email, code)}
        >
          Sign in with code
        </button>
      </div>
    </>
  );
}
