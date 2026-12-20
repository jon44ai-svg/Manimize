import { useEffect, useRef, useState } from "react";
import { isFavorite, loadFavorites } from "../model-intel/favorites";
import type { SettingsController } from "./controllerTypes";
import { ModelMenu } from "./ModelMenu";
import { keyStateLabel } from "./providerVisibility";
import "./modelSelector.css";

type ConnectionState = "mock" | "ready" | "no-key";

function connectionState(controller: SettingsController): ConnectionState {
  if (!controller.hydrated) return "no-key";
  if (controller.isMock) return "mock";
  const provider = controller.settings.provider;
  if (!provider.requiresKey) return "ready";
  return controller.hasSavedKey || controller.keyDraft.length > 0 ? "ready" : "no-key";
}

/** Exactly one unambiguous key state; never "Key set / no key needed". */
function connectionLabel(controller: SettingsController, state: ConnectionState): string {
  if (state === "mock") return "Mock provider (local) · No key needed";
  const provider = controller.settings.provider;
  const hasKey = controller.hasSavedKey || controller.keyDraft.length > 0;
  const keyState = keyStateLabel(provider.requiresKey, hasKey);
  return state === "no-key" ? `${keyState} — add one in Settings` : keyState;
}

export interface ModelSelectorProps {
  readonly controller: SettingsController;
  /**
   * Reliability warning seam (stream A): when @manimize/llm exports a
   * reliabilityWarning for the selected provider/model, the parent passes
   * it here; undefined/null renders nothing. No import dependency.
   */
  readonly reliabilityWarning?: string | null | undefined;
}

/**
 * Provider+model picker in the chat header (Open WebUI model-selector
 * pattern): one button showing provider and model (model wraps at a
 * smaller size instead of truncating), compact searchable menu with only
 * the providers enabled in Settings.
 */
export function ModelSelector({ controller, reliabilityWarning }: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const provider = controller.settings.provider;
  const favorite =
    provider.model.length > 0 &&
    isFavorite(loadFavorites(), { providerId: provider.id, model: provider.model });
  const state = connectionState(controller);
  const label = controller.hydrated
    ? connectionLabel(controller, state)
    : "Loading saved settings…";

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
        title={label}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`connection-dot connection-${state}`} aria-hidden="true" />
        <span className="model-selector-label">
          <span className="model-selector-provider">
            {favorite ? "★ " : ""}
            {controller.hydrated ? provider.name : "Loading…"}
          </span>
          <span className="model-selector-model">
            {!controller.hydrated
              ? "saved settings"
              : provider.model.length > 0
                ? provider.model
                : "no model"}
          </span>
        </span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ModelMenu
          controller={controller}
          connectionLabel={label}
          reliabilityWarning={reliabilityWarning}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
