/** Tunables for the local log store + log import/export (config, not literals). */

/** localStorage key for the persisted ring buffer (never contains keys). */
export const LOG_STORAGE_KEY = "manimize.logs.v1";
/** Ring-buffer caps: oldest entries evict first when either cap is exceeded. */
export const LOG_MAX_ENTRIES = 500;
export const LOG_MAX_SERIALIZED_CHARS = 512_000;
/** Per-entry field caps, applied on append and on import alike. */
export const LOG_MESSAGE_MAX_CHARS = 2_000;
export const LOG_FIELD_MAX_CHARS = 200;
export const LOG_LIST_MAX_ITEMS = 20;
export const LOG_LIST_ITEM_MAX_CHARS = 500;
/** Import caps: larger inputs are rejected (text) or truncated (entries). */
export const LOG_IMPORT_MAX_CHARS = 2_000_000;
export const LOG_IMPORT_MAX_ENTRIES = 1_000;
/** Export envelope identity; import validates both fields exactly. */
export const LOG_EXPORT_FORMAT = "manimize.logs";
export const LOG_EXPORT_VERSION = 1;
/** Filename stem; the download adds the date: manimize-logs-YYYY-MM-DD.json. */
export const LOG_EXPORT_FILENAME_STEM = "manimize-logs";
/** Replacement text wherever a secret pattern is scrubbed. */
export const REDACTED = "[redacted]";
/** How long export buttons show their outcome ("Shared", "Copied", …). */
export const LOG_FEEDBACK_MS = 2_000;
