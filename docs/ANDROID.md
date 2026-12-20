# Manimize on Android (debug APK spike)

Status 2026-12-20: Jo approved defaults (docs/DECISIONS.md 02:14 IST). Package app.manimize.android (tauri.android.conf.json), version 0.2.0, versionCode 2000, minSdk 26, arm64. Stable test signing: PAT cannot set Actions secrets (403), so the CI APK is re-signed locally with ~/workspace/manimize-signing/debug.keystore (outside repo; back it up — losing it breaks in-place upgrades). Cert SHA-256 C0:D1:DC:17:49:D8:51:AD:CA:57:4F:5D:7B:DD:4F:FE:15:04:3B:BC:40:B9:10:7B:65:04:B5:5A:C7:99:7B:D8. First delivered build upgrades over nothing (prior ephemeral CI APK never delivered). The APK is built by GitHub Actions
(`.github/workflows/android-apk.yml`), **not** on the dev VM — the VM
cannot build it (evidence below). No APK exists until the workflow's
first run completes; this document is the trigger + install guide.

The Android app is the same Tauri v2 shell as desktop
(`apps/desktop`), same frontend (`apps/web`). `src/lib.rs` already has
`#[cfg_attr(mobile, tauri::mobile_entry_point)]`, and the `keyring`
crate (4.2.0 in `Cargo.lock`) ships an `android-native-keyring-store`
backend, so no Rust changes were needed for the spike. Whether the
keychain and `http_request` commands actually work on-device is
exactly what the first APK tests.

## Why not build on the dev VM (blocker evidence, 2026-12-19)

Checked on the VM at main `94b082a`:

| Requirement | VM state |
| --- | --- |
| JDK 17 (`java`/`javac`) | **missing** (`command not found`) |
| Android SDK (`sdkmanager`, `adb`, `ANDROID_HOME`) | **missing**, no `~/Android`, `/opt/android*`, or env vars |
| Android NDK (`NDK_HOME`) | **missing** |
| Rust Android targets | only `x86_64-unknown-linux-gnu` installed |
| `cargo`/`rustc` | present in `~/.cargo/bin` (1.100.1) but **not on PATH**; `tauri info` reports them "not installed" |
| Tauri CLI | `@tauri-apps/cli` 2.13.1 present in `apps/desktop` |
| RAM | 7.8 GiB total, **353 MiB available** while parallel agents run; 1 GiB swap |
| Disk | 139 GiB free (not a blocker) |

Installing the toolchain locally means multi-GB downloads (JDK +
cmdline-tools + SDK platform/build-tools + NDK r27 + Rust Android
target) and then a Gradle daemon + `rustc`/`ld` Android link inside a
VM with ~0.35 GiB free — the same setup that already OOM-killed
mc-mobile APK builds on this VM. GitHub-hosted `ubuntu-24.04` runners
ship JDK 17, the Android SDK/NDK and rustup preinstalled, so CI is
both faster and the only reliable path. Revisit local builds only if
the VM gets a persistent SDK/NDK install and more RAM headroom.

## Trigger a build

Manual run (any branch, produces a workflow artifact):

- GitHub UI: repo → **Actions** → **Android APK (debug)** → **Run
  workflow**, or
- CLI: `gh workflow run android-apk.yml --ref <branch>`

Tagged run (artifact **plus** the APK attached to a GitHub Release):

```sh
git tag android-v0.1.0
git push origin android-v0.1.0   # v* tags trigger it too
```

The workflow: installs deps with bun (frozen lockfile), selects
JDK 17 + the preinstalled Android SDK/NDK 27.x, adds the
`aarch64-linux-android` Rust target, runs `tauri android init --ci`
(`gen/android` is gitignored, so it is regenerated from
`tauri.conf.json` every run), installs the SDK platform matching the
generated `compileSdk`, then
`tauri android build --debug --apk --target aarch64 --ci`.
`beforeBuildCommand` builds the web frontend into repo-root `dist/`
first. Output: `manimize-v<version>-debug.apk` (version from
`tauri.conf.json`, currently 0.1.0) plus a `.sha256` file, uploaded as
the `manimize-android-debug-apk` artifact (30-day retention) and, on
tag runs, attached to the Release. The run summary shows size and
SHA-256.

arm64 only, matching Jo's realme RMX3741. For a universal APK, drop
`--target aarch64` and add the other Rust Android targets in the
workflow.

## Install on the phone

1. Download the APK (Release asset, or Actions run → Artifacts) and
   verify it if you like: `sha256sum -c manimize-v0.1.0-debug.apk.sha256`.
2. Copy it to the phone (or download it there), tap it, and allow
   "install unknown apps" for the app you opened it from when Android
   asks. Debug builds are large (unstripped native lib); that is
   expected for a spike.
3. **Signature conflicts:** without the optional secret below, each CI
   run generates a fresh debug keystore, so a new APK will not install
   over a previous CI APK. Android will say the package conflicts /
   signatures differ — uninstall the old Manimize first, then install.
   App data (saved keys, scenes) is lost on uninstall.
4. With `adb` instead: `adb install -r manimize-v0.1.0-debug.apk`
   (`-r` still fails on a signature change; `adb uninstall
   app.manimize.desktop` first in that case).

### Stable debug signing (recommended before repeated test builds)

Generate a throwaway debug keystore once (any machine with a JDK),
base64 it, and store it as the repo secret
`ANDROID_DEBUG_KEYSTORE_B64`. The workflow installs it as
`~/.android/debug.keystore` before building, making every CI APK
upgrade-compatible. Use the standard debug credentials so Gradle
picks it up with no config: store/key password `android`, alias
`androiddebugkey`.

```sh
keytool -genkeypair -v -keystore debug.keystore -storepass android \
  -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
  -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
base64 -w0 debug.keystore | gh secret set ANDROID_DEBUG_KEYSTORE_B64
```

Never commit a keystore to the repo, and never use a future release
key for debug builds. Losing/rotating this key just means one
uninstall/reinstall cycle for testers.

## Identifier warning

The package name comes from the placeholder identifier
`app.manimize.desktop` in `tauri.conf.json`. That is fine for
sideloaded test builds, but it becomes the app's identity: changing
it later means Android treats it as a different app (no in-place
upgrade, data does not carry over). Pick the real identifier (and a
real release keystore) before any non-throwaway distribution; do not
publish this debug APK anywhere public.

## What to test on the first APK

- App launches to the chat UI at phone size; no blank webview.
- BYOK flow end to end: paste a provider key, send the sqrt prompt,
  tokens/cost shown. This exercises `http_request` (reqwest/rustls on
  Android) — and whether streaming arrives whole, as on desktop.
- Key persistence: save a key, force-stop, reopen. This exercises
  `keyring`'s Android backend, which is untested; a generic keychain
  error here is a known possible outcome (see desktop README "Honest
  limits"), and the frontend should fall back honestly, not claim the
  key persisted.
- Export/share (PNG/GIF/MP4) and scene gestures on touch.
- Note the APK size and cold-start time for the debug-vs-release call.

## Local build recipe (future machine with the toolchain)

Prerequisites: JDK 17, Android SDK (platform matching `compileSdk`,
build-tools, platform-tools) + NDK r27, Rust with the
`aarch64-linux-android` target, bun. Then:

```sh
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=/path/to/android-sdk
export NDK_HOME="$ANDROID_HOME/ndk/27.3.13750724"
bun install
bun run --cwd apps/desktop tauri android init   # once; gen/android
bun run --cwd apps/desktop tauri android build --debug --apk --target aarch64
# APK under apps/desktop/src-tauri/gen/android/app/build/outputs/apk/
```

## Known limits of this spike

- Debug build only: no release signing, no AAB, no Play. A release
  build needs a real keystore + `keystore.properties` wiring and the
  identifier decision above.
- `gen/android` is generated in CI and gitignored. The first custom
  Android code (permissions, plugins, manifest tweaks) means
  committing `gen/android` (minus build outputs) and adjusting
  `.gitignore`; the workflow already skips `init` if it exists.
- `frontendDist` was fixed in this change from `../../web/dist`
  (never built — vite emits repo-root `dist/`) to `../../../dist`.
  Without that fix every Tauri bundle, desktop included, would ship
  without a frontend or fail outright.
- Icons: the generated Android launcher icons derive from the
  existing `src-tauri/icons/` set; no Android-specific icon pass yet.

## Export saving (wave 3, 2026-12-20)

Bug: tapping "Export logs" in the APK did nothing. Android WebView
ignores blob-anchor downloads (`<a download href="blob:…">`), which
every export path used. All exports (logs, project JSON, GIF/MP4/
PNG/WebM, manifest) now go through the platform save port
(`apps/web/src/platform/saveFile.ts`): web keeps anchor download /
Web Share; Tauri sends base64 bytes (64 MiB cap, mirrored in Rust
config) to the Rust `save_export_file` command
(`apps/desktop/src-tauri/src/save_export.rs`), and every outcome —
saved path, shared, copied, cancelled, failed with reason — is
shown as a toast. Text exports fall back to the clipboard if
saving fails.

Choice: a hand-rolled Rust command instead of
tauri-plugin-dialog + tauri-plugin-fs. The dialog plugin's Android
save flow goes through the Storage Access Framework (content URIs,
plugin permissions/capabilities to configure per platform, JS
plugin packages to pin); the command keeps the existing
default-deny capability set (app commands need no plugin
permission — `capabilities/default.json` unchanged in grants) and
one code path for Android + desktop, at the cost of no save-as
picker. Revisit if Jo wants to choose the destination.

Where files land, in order: Tauri `download_dir()` (desktop:
the real Downloads folder; Android: app-sandboxed per Tauri docs),
then on Android the public `/storage/emulated/0/Download` —
scoped storage (API 29+) may reject direct writes there — then
`<app_data_dir>/Downloads`. The first writable dir wins, existing
files are never overwritten (`name (1).ext` suffixes), and the
returned path is toasted so the location is never a guess.
Honest limit: which dir actually accepts the write on Jo's realme
is unverified until the next APK is tested on-device; if it lands
in app storage, the toast path says so and the SAF dialog plugin
becomes the follow-up.
