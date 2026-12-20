import { useEffect } from "react";

/**
 * Track visualViewport (on-screen keyboard) into a CSS var so the
 * app shell — and with it the composer — stays above the keyboard
 * instead of being covered by it (Android WebView overlays it).
 */
export function useVisualViewportHeight(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null) return;
    const root = document.documentElement;
    const update = (): void => {
      root.style.setProperty("--app-viewport-height", `${viewport.height}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      root.style.removeProperty("--app-viewport-height");
    };
  }, []);
}
