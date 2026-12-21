import { useEffect } from "react";

/**
 * Visual viewport below this fraction of the layout viewport counts
 * as "on-screen keyboard open" (browser chrome alone never shrinks
 * it this far; a landscape keyboard takes roughly half the height).
 */
const KEYBOARD_OPEN_MAX_FRACTION = 0.75;

/**
 * Track visualViewport (on-screen keyboard) into a CSS var so the
 * app shell — and with it the composer — stays above the keyboard
 * instead of being covered by it (Android WebView overlays it).
 * Also toggles .keyboard-open on <html> so short landscape layouts
 * can drop non-essential chrome while typing (landscape.css).
 */
export function useVisualViewportHeight(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null) return;
    const root = document.documentElement;
    const update = (): void => {
      root.style.setProperty("--app-viewport-height", `${viewport.height}px`);
      root.classList.toggle(
        "keyboard-open",
        viewport.height < window.innerHeight * KEYBOARD_OPEN_MAX_FRACTION,
      );
    };
    update();
    viewport.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      root.style.removeProperty("--app-viewport-height");
      root.classList.remove("keyboard-open");
    };
  }, []);
}
