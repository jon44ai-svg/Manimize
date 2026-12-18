# Manimize desktop (Tauri v2 skeleton)

Same frontend as the website (`apps/web`), wrapped in a Tauri v2 shell.
The Rust core will own the OS keychain (BYOK keys), filesystem access,
sandboxed sidecars (Python/ffmpeg) and the updater — behind ports, with
default-deny capabilities (`src-tauri/capabilities/default.json`).

## Status

Skeleton only (M0). **Not built or verified in the dev VM: it has no
`cargo`/Rust toolchain and no platform webview libraries.** Verify on a
machine with the Tauri prerequisites for your OS
(https://v2.tauri.app/start/prerequisites/):

```sh
bun install
bun run --filter @manimize/desktop tauri icon path/to/icon.png  # generate icons/ (not committed yet)
bun run dev:desktop   # runs the web dev server + Tauri shell
bun run --filter @manimize/desktop build
```

Notes:

- `tauri.conf.json` points `frontendDist` at `../../web/dist` and runs the
  root `dev` / `build:web` scripts before dev/build.
- Bundle icons are referenced but not yet generated; `tauri build` needs
  them (command above). Dev mode works without final icons on most platforms.
- App identifier `app.manimize.desktop` is a placeholder — changing it later
  is possible before first release, painful after (signing/updater identity).
