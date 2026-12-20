import { useCallback, useEffect, useState } from "react";
import {
  CUSTOM_USER_PROMPT_CHANGED_EVENT,
  CUSTOM_USER_PROMPT_STORAGE_KEY,
  loadCustomUserPrompt,
  saveCustomUserPrompt,
} from "./customPromptStore";

/**
 * Shared custom-user-prompt state: Settings writes it, the inspector's
 * prompt-layers view reads it. Same-tab changes arrive via the store's
 * CustomEvent, other tabs via the storage event.
 */
export function useCustomUserPrompt(): {
  readonly prompt: string;
  setPrompt(prompt: string): void;
} {
  const [prompt, setPromptState] = useState<string>(() => loadCustomUserPrompt());

  useEffect(() => {
    const reload = () => setPromptState(loadCustomUserPrompt());
    const onStorage = (event: StorageEvent) => {
      if (event.key === CUSTOM_USER_PROMPT_STORAGE_KEY) reload();
    };
    window.addEventListener(CUSTOM_USER_PROMPT_CHANGED_EVENT, reload);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CUSTOM_USER_PROMPT_CHANGED_EVENT, reload);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setPrompt = useCallback((next: string) => {
    setPromptState(next);
    saveCustomUserPrompt(next);
  }, []);

  return { prompt, setPrompt };
}
