import { validateScene, type Scene } from "@manimize/ir";
import { base64UrlToBytes, bytesToBase64Url, pipeThroughCapped } from "./bytes";
import {
  SHARE_ENVELOPE_KIND,
  SHARE_FORBIDDEN_KEYS,
  SHARE_MARKER_GZIP,
  SHARE_MARKER_RAW,
  SHARE_MAX_DECODED_BYTES,
  SHARE_MAX_PAYLOAD_CHARS,
  SHARE_PAYLOAD_VERSION,
} from "./config";

/**
 * Share payload codec: `v<version><marker><base64url>` where the decoded
 * bytes are the UTF-8 JSON envelope `{v, kind, scene}`, gzip-compressed
 * when CompressionStream exists (marker `g`), raw otherwise (marker `r`).
 * Decoding treats the payload as hostile: size caps first, JSON.parse
 * only (never eval), strict envelope keys, forbidden-key scan, then the
 * IR schema validator. Only the Scene is ever encoded — no chat
 * messages, provider config, or API keys exist in this shape.
 */

export type ShareEncodeResult =
  | { readonly ok: true; readonly payload: string }
  | { readonly ok: false; readonly reason: "too-large"; readonly payloadChars: number };

type ShareDecodeFailure =
  | "too-large"
  | "bad-version"
  | "bad-encoding"
  | "bad-envelope"
  | "forbidden-key"
  | "invalid-scene";

export type ShareDecodeResult =
  | { readonly ok: true; readonly scene: Scene }
  | { readonly ok: false; readonly reason: ShareDecodeFailure; readonly message: string };

export async function encodeSceneShare(scene: Scene): Promise<ShareEncodeResult> {
  const envelope = { v: SHARE_PAYLOAD_VERSION, kind: SHARE_ENVELOPE_KIND, scene };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(envelope));
  const canCompress = typeof CompressionStream !== "undefined";
  const body = canCompress
    ? await pipeThroughCapped(jsonBytes, new CompressionStream("gzip"), SHARE_MAX_DECODED_BYTES)
    : jsonBytes;
  if (body === null) return { ok: false, reason: "too-large", payloadChars: jsonBytes.length };
  const marker = canCompress ? SHARE_MARKER_GZIP : SHARE_MARKER_RAW;
  const payload = `v${SHARE_PAYLOAD_VERSION}${marker}${bytesToBase64Url(body)}`;
  if (payload.length > SHARE_MAX_PAYLOAD_CHARS) {
    return { ok: false, reason: "too-large", payloadChars: payload.length };
  }
  return { ok: true, payload };
}

function failure(reason: ShareDecodeFailure, message: string): ShareDecodeResult {
  return { ok: false, reason, message };
}

function containsForbiddenKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsForbiddenKey);
  if (typeof value !== "object" || value === null) return false;
  return Object.entries(value).some(
    ([key, nested]) =>
      SHARE_FORBIDDEN_KEYS.includes(key.toLowerCase()) || containsForbiddenKey(nested),
  );
}

async function inflatePayload(
  marker: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (marker !== SHARE_MARKER_GZIP) {
    return bytes.length <= SHARE_MAX_DECODED_BYTES ? bytes : null;
  }
  if (typeof DecompressionStream === "undefined") return null;
  return pipeThroughCapped(bytes, new DecompressionStream("gzip"), SHARE_MAX_DECODED_BYTES);
}

export async function decodeSharePayload(payload: string): Promise<ShareDecodeResult> {
  if (payload.length > SHARE_MAX_PAYLOAD_CHARS) {
    return failure("too-large", "This share link is too large to open safely.");
  }
  const versionMatch = /^v(\d+)([gr])/.exec(payload);
  if (versionMatch === null || Number(versionMatch[1]) !== SHARE_PAYLOAD_VERSION) {
    return failure("bad-version", "This share link uses an unsupported format version.");
  }
  const bytes = base64UrlToBytes(payload.slice(versionMatch[0].length));
  if (bytes === null || bytes.length === 0) {
    return failure("bad-encoding", "This share link is damaged (invalid encoding).");
  }
  let jsonBytes: Uint8Array<ArrayBuffer> | null;
  try {
    jsonBytes = await inflatePayload(versionMatch[2] ?? "", bytes);
  } catch {
    return failure("bad-encoding", "This share link is damaged (decompression failed).");
  }
  if (jsonBytes === null) {
    return failure("too-large", "This share link expands beyond the safe size limit.");
  }
  let envelope: unknown;
  try {
    envelope = JSON.parse(new TextDecoder().decode(jsonBytes));
  } catch {
    return failure("bad-envelope", "This share link is damaged (invalid JSON).");
  }
  if (typeof envelope !== "object" || envelope === null || Array.isArray(envelope)) {
    return failure("bad-envelope", "This share link does not contain a Manimize scene.");
  }
  const record: Record<string, unknown> = { ...envelope };
  const keys = Object.keys(record).sort().join(",");
  if (keys !== "kind,scene,v" || record["v"] !== SHARE_PAYLOAD_VERSION) {
    return failure("bad-envelope", "This share link does not contain a Manimize scene.");
  }
  if (record["kind"] !== SHARE_ENVELOPE_KIND) {
    return failure("bad-envelope", "This share link does not contain a Manimize scene.");
  }
  if (containsForbiddenKey(envelope)) {
    return failure("forbidden-key", "This share link contains fields Manimize never shares.");
  }
  const validated = validateScene(record["scene"]);
  if (!validated.ok) {
    return failure("invalid-scene", `The shared scene is invalid: ${validated.error.message}`);
  }
  return { ok: true, scene: validated.scene };
}
