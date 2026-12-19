# Manimize desktop (Tauri v2)

Same frontend as the website (`apps/web`), wrapped in a Tauri v2 shell.
Desktop-only APIs live behind one port, `apps/web/src/platform/`
(`isTauri`, `platformFetch`, `keychainStore`), so the frontend stays
portable to web and a future Android build. Capabilities stay
default-deny (`src-tauri/capabilities/default.json` grants only
`core:default`; no fs/shell/dialog/http plugin is granted). Sandboxed
sidecars (Python/ffmpeg) and the updater are still future work.

## Rust commands (M2)

Registered in `src-tauri/src/lib.rs`, wrapped type-safely by
`apps/web/src/platform/tauri-bridge.ts` (no `@tauri-apps/api`
dependency; detection reads `window.__TAURI_INTERNALS__`):

- `keychain_set(service, account, secret)` / `keychain_get` →
  `Option<String>` / `keychain_delete` (idempotent) — BYOK keys in the
  OS credential store via the `keyring` crate (macOS Keychain, Windows
  Credential Manager, Linux Secret Service). Per-device only: never
  synced, exported, or logged. On web, `keychainStore.available` is
  `false` and get/set/delete are null/no-op, so callers fall back to
  session/remembered storage instead of believing a key persisted.
- `http_request({method, url, headers, body, timeoutMs})` →
  `{status, headers, body}` via `reqwest` (rustls). Exists because
  several provider APIs send no CORS headers, so a webview `fetch`
  fails where a native request succeeds. URL policy
  (`src-tauri/src/url_policy/`): `https:` to any host except cloud
  metadata endpoints (169.254.169.254, fd00:ec2::254,
  100.100.100.200, metadata.google.internal), `http:` only to
  loopback (local Ollama/LM Studio/mock), other schemes and
  credentialed URLs rejected, every redirect hop re-validated. It
  checks the URL as written, not DNS resolution, and plain-http LAN
  providers are rejected (use https or a loopback tunnel). Headers
  and bodies are never logged; errors are static categories that
  never echo the URL/headers/body. Tunables (timeouts, size caps) are
  in `src-tauri/src/config.rs`.

### Honest limits

- **No streaming over IPC.** `http_request` buffers the whole response
  (16 MiB cap) and returns it in one message, so on desktop an SSE
  reply arrives whole at the end: `onTextDelta` fires once with the
  full text. Web fetch streams normally. Likewise aborting unblocks
  the TS caller, but the Rust request runs to completion/timeout.
- **Keychain is untested on a real OS store** in this milestone (unit
  tests cover id validation and the URL policy only). Linux needs a
  running Secret Service provider (gnome-keyring/KWallet) and may
  prompt to unlock; Windows caps a credential blob at 2560 bytes. A
  platform without a store (e.g. a future Android build before its
  keystore wiring) fails per call with a generic error even though
  `keychainStore.available` reports `true` inside Tauri.

## CSP tradeoff

`tauri.conf.json` sets
`connect-src 'self' ipc: http://ipc.localhost https: http://localhost:* http://127.0.0.1:*`.
`ipc:`/`http://ipc.localhost` are Tauri's own IPC transport (without
them `invoke` is blocked). The broad `https:` (plus loopback http) is
deliberate: provider endpoints are user-configured BYOK URLs, so no
fixed host list can be baked into the CSP, and direct webview fetch
remains available as the streaming path where CORS allows it. The
cost: CSP no longer constrains where the webview can send data, so
XSS defence rests on `default-src 'self'` (no remote scripts/styles/
images) plus the Rust URL policy on the native path. If providers
ever become a fixed registry, narrow `connect-src` to those hosts.

## Verify

Needs the Tauri prerequisites for your OS
(https://v2.tauri.app/start/prerequisites/) — on Linux that includes
the GTK/WebKit dev libraries, without which `cargo check` fails in
`gdk-sys` before reaching this crate:

```sh
bun install
cd apps/desktop/src-tauri && cargo check && cargo test
bun run dev:desktop   # runs the web dev server + Tauri shell
bun run --filter @manimize/desktop build
```

Notes:

- `tauri.conf.json` points `frontendDist` at `../../../dist` (the
  repo-root `dist/` that `apps/web`'s vite `outDir` emits; it
  previously pointed at a never-built `apps/web/dist`) and runs the
  root `dev` / `build:web` scripts before dev/build.
- Android: sideloadable debug APKs are built in CI, not on the dev
  VM — see `docs/ANDROID.md` and `.github/workflows/android-apk.yml`.
- App identifier `app.manimize.desktop` is a placeholder — changing it
  later is possible before first release, painful after (signing/
  updater identity).
