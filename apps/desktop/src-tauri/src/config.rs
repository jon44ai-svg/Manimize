//! Tunables for the Rust platform commands (config, not magic literals).
//! The HTTP defaults mirror `packages/llm/src/config.ts`
//! (`GENERATION_LIMITS.requestTimeoutMs`); keep them in step by hand —
//! there is no codegen across the IPC boundary.

use std::time::Duration;

/// Total deadline for one `http_request` (connect through body read)
/// when the caller does not pass `timeoutMs`. Must stay ABOVE the
/// longest JS deadline (generation 120s; model-list/catalog discovery
/// 90s) so the JS side — which can name what timed out and offer
/// cancel/retry — always fires first. At 120s it raced generation.
pub const DEFAULT_HTTP_TIMEOUT: Duration = Duration::from_millis(180_000);
/// Caller-supplied timeouts are clamped into this range.
pub const MIN_HTTP_TIMEOUT: Duration = Duration::from_millis(1_000);
pub const MAX_HTTP_TIMEOUT: Duration = Duration::from_millis(300_000);
/// Connect-phase deadline, so a dead host fails before the total deadline.
pub const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
/// Redirect hops followed, each re-validated against the URL policy.
pub const MAX_REDIRECTS: usize = 5;
/// Response body cap. Provider JSON/SSE replies are far below this; the
/// cap exists so a hostile or broken endpoint cannot exhaust memory,
/// since the whole body is buffered before crossing IPC.
pub const MAX_RESPONSE_BODY_BYTES: usize = 16 * 1024 * 1024;
/// Request body cap (prompts are capped far lower on the TS side).
pub const MAX_REQUEST_BODY_BYTES: usize = 4 * 1024 * 1024;
/// Header count cap for one request.
pub const MAX_REQUEST_HEADERS: usize = 64;

/// Keychain identifier (`service` / `account`) length cap, in chars.
pub const MAX_KEYCHAIN_ID_CHARS: usize = 256;
/// Secret length cap, in bytes. Note Windows Credential Manager caps a
/// credential blob at 2560 bytes, so a secret this command accepts can
/// still be rejected by that store; the error surfaces, nothing is
/// truncated.
pub const MAX_SECRET_BYTES: usize = 8 * 1024;

/// Export save (`save_export_file`) caps. `MAX_EXPORT_FILE_BYTES`
/// mirrors `MAX_SAVE_FILE_BYTES` in
/// `apps/web/src/platform/config.ts`; keep in step by hand.
pub const MAX_EXPORT_FILE_BYTES: usize = 64 * 1024 * 1024;
pub const MAX_EXPORT_FILENAME_CHARS: usize = 120;
pub const MAX_EXPORT_MIME_CHARS: usize = 128;
/// Suffix attempts (`name (1).ext`, …) before giving up on a dir.
pub const MAX_SAVE_FILENAME_ATTEMPTS: usize = 100;
/// Public Download dir on Android. Scoped storage (API 29+) may
/// reject direct writes here; the save command then falls back to
/// app storage and returns that path instead of failing silently.
#[cfg(target_os = "android")]
pub const ANDROID_PUBLIC_DOWNLOAD_DIR: &str = "/storage/emulated/0/Download";

/// Native speech (`speech_*` commands, wave 4) caps. Mirrors
/// `MAX_SPEAK_CHARS` / rate / pitch bounds in
/// `apps/web/src/platform/speechConfig.ts`; keep in step by hand.
pub const MAX_SPEAK_CHARS: usize = 20_000;
pub const MIN_SPEECH_RATE: f64 = 0.5;
pub const MAX_SPEECH_RATE: f64 = 2.0;
pub const MIN_SPEECH_PITCH: f64 = 0.5;
pub const MAX_SPEECH_PITCH: f64 = 1.5;
/// Only languages the UI offers; anything else is rejected, not
/// silently mapped to a default voice.
pub const SPEECH_LANGUAGES: [&str; 2] = ["en-US", "he-IL"];
