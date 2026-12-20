import { useSyncExternalStore } from "react";
import { TOAST_DISMISS_MS, TOAST_MAX_VISIBLE } from "./config.js";
import type { SaveFileResult } from "./saveFile.js";
import "./toast.css";

/**
 * Minimal toast system: export outcomes must be visible, never a
 * silent no-op (the Android "Export logs did nothing" bug). A module
 * store + one mounted <Toasts/>; callers use showToast or
 * toastForSaveResult. Positioned above the phone bottom nav.
 */

export type ToastTone = "success" | "error" | "info";

export interface Toast {
  readonly id: number;
  readonly tone: ToastTone;
  readonly message: string;
}

let toasts: readonly Toast[] = [];
let nextToastId = 1;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function showToast(tone: ToastTone, message: string): void {
  const toast: Toast = { id: nextToastId, tone, message };
  nextToastId += 1;
  toasts = [...toasts, toast].slice(-TOAST_MAX_VISIBLE);
  emit();
  window.setTimeout(() => {
    toasts = toasts.filter((entry) => entry.id !== toast.id);
    emit();
  }, TOAST_DISMISS_MS);
}

/** Map a save-port result to a visible toast; returns the result. */
export function toastForSaveResult(result: SaveFileResult): SaveFileResult {
  switch (result.kind) {
    case "saved":
      showToast("success", `Saved ${result.detail}`);
      break;
    case "shared":
      showToast("success", `Shared ${result.detail}`);
      break;
    case "copied":
      showToast("success", result.detail);
      break;
    case "cancelled":
      showToast("info", result.detail);
      break;
    case "failed":
      showToast("error", result.detail);
      break;
  }
  return result;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function Toasts() {
  const visible = useSyncExternalStore(subscribe, () => toasts);
  return (
    <div className="toast-stack" aria-live="polite">
      {visible.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone}`} role="status">
          {toast.message}
        </div>
      ))}
    </div>
  );
}
