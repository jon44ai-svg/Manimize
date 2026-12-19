import { useEffect, useRef, useState } from "react";
import { ModelMenu } from "./ModelMenu";
import { providerLabel } from "./turnStatus";
import type { SettingsController } from "./controllerTypes";

type ConnectionState = "mock" | "ready" | "no-key";

function connectionState(controller: SettingsController): ConnectionState {
  if (controller.isMock) return "mock";
  const provider = controller.settings.provider;
  if (!provider.requiresKey) return "ready";
  return controller.hasSavedKey || controller.keyDraft.length > 0 ? "ready" : "no-key";
}

const CONNECTION_LABELS: Readonly<Record<ConnectionState, string>> = {
  mock: "Mock provider (local)",
  ready: "Key set / no key needed",
  "no-key": "No API key — add one in Settings",
};

/**
 * Provider+model picker in the chat header (Open WebUI model-selector
 * pattern): one button showing the current pair with a connection dot,
 * compact menu with presets, fetched models, and manual model entry.
 * Edits the same settings state as the Settings panel.
 */
export function ModelSelector({ controller }: { readonly controller: SettingsController }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const provider = controller.settings.provider;
  const state = connectionState(controller);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (rootRef.current !== null && target instanceof Node && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="model-selector" ref={rootRef}>
      <button
        type="button"
        data-testid="model-selector"
        aria-haspopup="menu"
        aria-expanded={open}
        title={CONNECTION_LABELS[state]}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`connection-dot connection-${state}`} aria-hidden="true" />
        <span className="model-selector-label">{providerLabel(provider)}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ModelMenu
          controller={controller}
          connectionLabel={CONNECTION_LABELS[state]}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
