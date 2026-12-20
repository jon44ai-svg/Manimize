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

/** Where the app runs; Android is Tauri too, but not "desktop". */
export type PlatformKind = "web" | "android" | "desktop";

/**
 * Classify from the injected root + user agent. A plain Android
 * browser is still "web" (anchor downloads work there); only the
 * Tauri Android shell — where they silently don't — is "android".
 */
export function platformKindOf(root: unknown, userAgent: string): PlatformKind {
  if (detectTauri(root) === null) return "web";
  return /android/i.test(userAgent) ? "android" : "desktop";
}

/** Settings label naming where BYOK keys live on this platform. */
export function platformLabelFor(kind: PlatformKind): string {
  switch (kind) {
    case "android":
      return "Android app — keys in Android Keystore";
    case "desktop":
      return "Desktop app (Tauri) — keys in OS keychain";
    case "web":
      return "Web — keys stay in this browser";
  }
}

/** The real user agent, or "" outside a browser. */
export function browserUserAgent(): string {
  return typeof navigator === "undefined" ? "" : navigator.userAgent;
}
