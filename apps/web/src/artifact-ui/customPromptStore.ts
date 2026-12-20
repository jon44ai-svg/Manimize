/**
 * Custom user prompt persistence (wave3 stream D): the user's standing
 * customization, layered system -> custom user -> artifact prompt ->
 * context. Stored in its own localStorage record following the existing
 * settings-store pattern (chat/settingsMapping.ts disabled providers):
 * storage/AppSettings has no field for it and saveSettings drops unknown
 * fields, so a separate additive record keeps it backward-compatible.
 * Integrator may later fold it into AppSettings / stream C settings.
 * Never throws: corrupt or blocked storage degrades to empty/session-only.
 */

export const CUSTOM_USER_PROMPT_STORAGE_KEY = "manimize.customUserPrompt.v1";
export const CUSTOM_USER_PROMPT_CHANGED_EVENT = "manimize:custom-user-prompt-changed";
const RECORD_VERSION = 1;

/** Minimal Web Storage surface; injectable so tests run in Node. */
export interface PromptStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultBackend(): PromptStorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Parse the persisted record; absent/corrupt means no custom prompt. */
export function parseCustomUserPrompt(raw: string | null): string {
  if (raw === null) return "";
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "string") return parsed;
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const prompt = Reflect.get(parsed, "prompt");
      return typeof prompt === "string" ? prompt : "";
    }
    return "";
  } catch {
    return "";
  }
}

export function loadCustomUserPrompt(backend: PromptStorageLike | null = defaultBackend()): string {
  if (backend === null) return "";
  try {
    return parseCustomUserPrompt(backend.getItem(CUSTOM_USER_PROMPT_STORAGE_KEY));
  } catch {
    return "";
  }
}

export function saveCustomUserPrompt(
  prompt: string,
  backend: PromptStorageLike | null = defaultBackend(),
): void {
  if (backend !== null) {
    try {
      backend.setItem(
        CUSTOM_USER_PROMPT_STORAGE_KEY,
        JSON.stringify({ version: RECORD_VERSION, prompt }),
      );
    } catch {
      // Storage full/blocked: the prompt still applies for this session.
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CUSTOM_USER_PROMPT_CHANGED_EVENT));
  }
}
