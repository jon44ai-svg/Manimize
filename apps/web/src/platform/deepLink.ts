/**
 * Android deep links (manimize:// and https://jon44ai-svg.github.io/
 * Manimize/...) open the app; map them onto in-app routes. No-op on web.
 */
export function deepLinkTarget(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "manimize:") {
      const path = `/${parsed.hostname}${parsed.pathname}`.replace(/\/{2,}/g, "/");
      return `${path === "/" ? "/chat" : path}${parsed.search}${parsed.hash}`;
    }
    if (parsed.hostname === "jon44ai-svg.github.io") {
      const path = parsed.pathname.replace(/^\/Manimize/, "") || "/";
      return `${path}${parsed.search}${parsed.hash}`;
    }
    return null;
  } catch {
    return null;
  }
}

export async function installDeepLinkHandler(): Promise<void> {
  if (!("__TAURI_INTERNALS__" in window)) return;
  try {
    const { getCurrent, onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
    const open = (urls: readonly string[] | null): void => {
      const target = urls?.map(deepLinkTarget).find((value) => value !== null);
      if (target !== undefined && target !== null) window.location.assign(target);
    };
    open(await getCurrent());
    await onOpenUrl(open);
  } catch {
    // Deep links are best-effort; the app works without them.
  }
}
