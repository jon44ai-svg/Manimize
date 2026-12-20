/** Tunables for the platform port (config, not magic literals). */

/**
 * Largest export handed to the Rust `save_export_file` command. The
 * bytes cross IPC as base64 inside JSON (+33%), so this also bounds
 * peak memory on both sides. Mirrored in
 * `apps/desktop/src-tauri/src/config.rs`; keep in step by hand.
 */
export const MAX_SAVE_FILE_BYTES = 64 * 1024 * 1024;
/** Base64 chunk size; a multiple of 3 so chunks encode independently. */
export const BASE64_CHUNK_BYTES = 49_152;
/** Filename cap after sanitization, extension preserved. */
export const MAX_FILENAME_CHARS = 120;
/** Delay before revoking a web download's object URL. */
export const ANCHOR_REVOKE_DELAY_MS = 1_000;
/** Toast lifetime and stack cap (newest wins). */
export const TOAST_DISMISS_MS = 4_500;
export const TOAST_MAX_VISIBLE = 3;
