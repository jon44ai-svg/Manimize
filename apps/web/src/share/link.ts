import type { Scene } from "@manimize/ir";
import { encodeSceneShare } from "./codec";
import { SHARE_HASH_PREFIX } from "./config";

/**
 * Share URL construction/parsing. The link targets the chat route with
 * the payload in the hash: `<origin><base>/chat#/s/<payload>`. The hash
 * is never sent to GitHub Pages, so neither the SPA 404 fallback nor the
 * TanStack basepath can mangle it; the router gate (ShareScenePage)
 * intercepts the hash before the chat page adopts anything.
 */

export interface ShareLinkBase {
  readonly origin: string;
  /** Vite base, e.g. "/" locally or "/Manimize/" on GitHub Pages. */
  readonly basePath: string;
}

export type ShareLinkResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly message: string };

export function shareUrlForPayload(payload: string, base: ShareLinkBase): string {
  const basePath = base.basePath.endsWith("/") ? base.basePath : `${base.basePath}/`;
  return `${base.origin}${basePath}chat${SHARE_HASH_PREFIX}${payload}`;
}

export async function buildShareLink(scene: Scene, base: ShareLinkBase): Promise<ShareLinkResult> {
  const encoded = await encodeSceneShare(scene);
  if (!encoded.ok) {
    return {
      ok: false,
      message:
        `This scene is too large for a share link (${encoded.payloadChars} characters). ` +
        "Use Export in the chat toolbar to save a project file instead.",
    };
  }
  return { ok: true, url: shareUrlForPayload(encoded.payload, base) };
}

/** Current page as link base; null outside a browser (tests pass a base). */
export function currentShareLinkBase(): ShareLinkBase | null {
  if (typeof window === "undefined") return null;
  return { origin: window.location.origin, basePath: import.meta.env.BASE_URL };
}

/** Payload from a location hash, or null when it is not a share link. */
export function sharePayloadFromHash(hash: string): string | null {
  if (!hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const payload = hash.slice(SHARE_HASH_PREFIX.length);
  return payload.length > 0 ? payload : null;
}

export type CopyShareLinkResult =
  | { readonly ok: true; readonly url: string; readonly copied: boolean }
  | { readonly ok: false; readonly message: string };

/**
 * Build the link and copy it when the Clipboard API allows. `copied:
 * false` means the caller must show the URL for manual copy (the panel
 * renders it in a selectable input).
 */
export async function copyShareLink(scene: Scene): Promise<CopyShareLinkResult> {
  const base = currentShareLinkBase();
  if (base === null) return { ok: false, message: "Share links need a browser page." };
  const link = await buildShareLink(scene, base);
  if (!link.ok) return link;
  try {
    await navigator.clipboard.writeText(link.url);
    return { ok: true, url: link.url, copied: true };
  } catch {
    return { ok: true, url: link.url, copied: false };
  }
}
