import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Stage slot wrapper with a fullscreen toggle (wave4 stream A).
 * The toggle button only shows in landscape phone layout (and while
 * expanded, so the exit stays reachable after rotating) — see
 * landscape.css. Native fullscreen is requested where available;
 * where the WebView refuses, the .stage-expanded overlay class alone
 * gives the same full-viewport stage. Escape exits the fallback;
 * native fullscreen handles its own Escape/back.
 */
export function StageFullscreenSlot(props: { readonly children: ReactNode }) {
  const slotRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const syncWithNative = (): void => {
      if (document.fullscreenElement === null) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", syncWithNative);
    return () => document.removeEventListener("fullscreenchange", syncWithNative);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const exitOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && document.fullscreenElement === null) setExpanded(false);
    };
    document.addEventListener("keydown", exitOnEscape);
    return () => document.removeEventListener("keydown", exitOnEscape);
  }, [expanded]);

  const toggle = (): void => {
    if (expanded) {
      setExpanded(false);
      if (document.fullscreenElement !== null) {
        void document.exitFullscreen().catch(() => undefined);
      }
      return;
    }
    setExpanded(true);
    const request = slotRef.current?.requestFullscreen();
    if (request !== undefined) void request.catch(() => undefined);
  };

  return (
    <div
      ref={slotRef}
      className={`chat-slot chat-slot-stage${expanded ? " stage-expanded" : ""}`}
      data-testid="stage-slot"
    >
      <div className="stage-slot-toolbar">
        <button
          type="button"
          data-testid="stage-fullscreen-toggle"
          aria-pressed={expanded}
          onClick={toggle}
        >
          {expanded ? "Exit fullscreen" : "⛶ Fullscreen"}
        </button>
      </div>
      {props.children}
    </div>
  );
}
