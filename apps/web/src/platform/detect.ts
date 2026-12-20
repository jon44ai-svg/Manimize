/**
 * Tauri detection without importing `@tauri-apps/api` (no new dependency
 * for one function). Tauri v2 injects `window.__TAURI_INTERNALS__` with
 * an `invoke` function before app code runs; that is the whole bridge
 * this port needs. Everything is validated from `unknown` — no casts —
 * so a page that merely defines a lookalike global fails closed to the
 * web fallback instead of crashing.
 */

export interface TauriInternals {
  invoke(command: string, args: Readonly<Record<string, unknown>>): Promise<unknown>;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function readInvoke(value: unknown): TauriInternals | null {
  if (!isRecord(value)) {
    return null;
  }
  const invoke: unknown = value["invoke"];
  if (typeof invoke !== "function") {
    return null;
  }
  return {
    // Wrap rather than return the raw function: the real invoke relies
    // on its receiver, and the wrapper pins the declared signature.
    invoke: (command, args) => {
      const result: unknown = Reflect.apply(invoke, value, [command, args]);
      return result instanceof Promise ? result : Promise.resolve(result);
    },
  };
}

/** Internals from an injected root (window in the app, a fake in tests). */
export function detectTauri(root: unknown): TauriInternals | null {
  if (!isRecord(root)) {
    return null;
  }
  return readInvoke(root["__TAURI_INTERNALS__"]);
}

/** The real window, or null outside a browser (node tests, SSR). */
export function browserRoot(): unknown {
  return typeof window === "undefined" ? null : window;
}

/** Runtime kind for honest platform labels (Android Tauri is not "Desktop"). */
export type PlatformKind = "android-tauri" | "desktop-tauri" | "android-web" | "web";

export function detectPlatformKind(root: unknown, userAgent: string): PlatformKind {
  const android = /android/i.test(userAgent);
  if (detectTauri(root) !== null) return android ? "android-tauri" : "desktop-tauri";
  return android ? "android-web" : "web";
}

export function platformKindLabel(kind: PlatformKind): string {
  switch (kind) {
    case "android-tauri":
      return "Android app (Tauri) — keys stay on this device";
    case "desktop-tauri":
      return "Desktop app (Tauri) — keys in OS keychain";
    case "android-web":
      return "Web (Android) — keys stay in this browser";
    case "web":
      return "Web — keys stay in this browser";
  }
}
