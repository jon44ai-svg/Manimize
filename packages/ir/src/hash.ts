import type { Scene } from "./schema.js";

/**
 * Deterministic JSON: object keys sorted recursively, arrays in order.
 * Rejects values JSON cannot represent faithfully (undefined, functions,
 * symbols, bigint, non-finite numbers, cycles) instead of silently dropping
 * them — a hash must never claim two different scenes are identical.
 */
export function stableStringify(value: unknown): string {
  const seen = new Set<object>();
  const encode = (v: unknown, path: string): string => {
    if (v === null) return "null";
    switch (typeof v) {
      case "number":
        if (!Number.isFinite(v))
          throw new TypeError(`stableStringify: non-finite number at ${path}`);
        return JSON.stringify(v);
      case "string":
      case "boolean":
        return JSON.stringify(v);
      case "object": {
        if (seen.has(v)) throw new TypeError(`stableStringify: circular reference at ${path}`);
        seen.add(v);
        try {
          if (Array.isArray(v)) {
            return `[${v.map((item, i) => encode(item, `${path}[${i}]`)).join(",")}]`;
          }
          const record = v as Record<string, unknown>;
          const keys = Object.keys(record).sort();
          const parts = keys.map(
            (key) => `${JSON.stringify(key)}:${encode(record[key], `${path}.${key}`)}`,
          );
          return `{${parts.join(",")}}`;
        } finally {
          seen.delete(v);
        }
      }
      default:
        throw new TypeError(`stableStringify: unsupported type ${typeof v} at ${path}`);
    }
  };
  return encode(value, "$");
}

/** SHA-256 hex digest of any value's stable stringification (WebCrypto). */
export async function hashStableValue(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(stableStringify(value));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** SHA-256 hex digest of a scene's stable stringification (WebCrypto: browser + Node + Tauri). */
export async function hashScene(scene: Scene): Promise<string> {
  return hashStableValue(scene);
}
