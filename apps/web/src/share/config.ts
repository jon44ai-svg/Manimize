/**
 * Share-link tunables. A share link carries the whole scene in the URL
 * hash (`<base>/chat#/s/<payload>`): no server, nothing uploaded, and the
 * hash never reaches GitHub Pages, so the SPA fallback and the TanStack
 * basepath are both irrelevant to the payload. See docs/SHARE.md.
 */

/** Hash route prefix; the payload follows it verbatim. */
export const SHARE_HASH_PREFIX = "#/s/";

/** Payload format version; bump only with a decoder for the old version. */
export const SHARE_PAYLOAD_VERSION = 1;

/** Envelope discriminator inside the decoded JSON. */
export const SHARE_ENVELOPE_KIND = "manimize.scene";

/**
 * Hard cap on payload characters. Beyond this, URLs get mangled by chat
 * apps and proxies; the UI falls back to project-file export instead.
 */
export const SHARE_MAX_PAYLOAD_CHARS = 8_000;

/**
 * Hard cap on decoded envelope bytes, enforced while decompressing so a
 * crafted gzip payload cannot expand unboundedly in memory.
 */
export const SHARE_MAX_DECODED_BYTES = 262_144;

/** Compression markers, the character after the version prefix. */
export const SHARE_MARKER_GZIP = "g";
export const SHARE_MARKER_RAW = "r";

/**
 * Object keys that must never appear in a share payload, at any depth.
 * The payload is built from the Scene alone (which has no such fields),
 * and decoding rejects payloads carrying them, so a link can neither leak
 * nor smuggle credentials. Compared case-insensitively.
 */
export const SHARE_FORBIDDEN_KEYS: readonly string[] = [
  "apikey",
  "api_key",
  "authorization",
  "password",
  "secret",
  "token",
  "accesstoken",
  "refreshtoken",
  "privatekey",
];
