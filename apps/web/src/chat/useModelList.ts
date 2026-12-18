import { useCallback, useState } from "react";
import { createLlmClient, type ProviderConfig } from "@manimize/llm";
import { platformFetch } from "../platform/index";
import { errorMessage, scrubSecrets } from "./errors";

const MODEL_LIST_TIMEOUT_MS = 30_000;

export interface ModelListController {
  readonly models: readonly string[];
  readonly modelListError: string | null;
  readonly fetchingModels: boolean;
  fetchModels(): Promise<void>;
  resetModels(): void;
}

/** Model discovery via the provider's list endpoint (manual entry always works). */
export function useModelList(
  getProvider: () => ProviderConfig,
  getApiKey: () => string | null,
): ModelListController {
  const [models, setModels] = useState<readonly string[]>([]);
  const [modelListError, setModelListError] = useState<string | null>(null);
  const [fetchingModels, setFetchingModels] = useState(false);

  const resetModels = useCallback(() => {
    setModels([]);
    setModelListError(null);
  }, []);

  const fetchModels = useCallback(async () => {
    setFetchingModels(true);
    setModelListError(null);
    try {
      const result: unknown = await createLlmClient().listModels({
        provider: getProvider(),
        apiKey: getApiKey(),
        signal: AbortSignal.timeout(MODEL_LIST_TIMEOUT_MS),
        fetchFn: platformFetch,
      });
      const list = Array.isArray(result)
        ? result.filter((item): item is string => typeof item === "string")
        : [];
      setModels(list);
      if (list.length === 0) {
        setModelListError("Provider returned no models — type a model name manually.");
      }
    } catch (error) {
      setModelListError(scrubSecrets(errorMessage(error), [getApiKey()]));
    } finally {
      setFetchingModels(false);
    }
  }, [getProvider, getApiKey]);

  return { models, modelListError, fetchingModels, fetchModels, resetModels };
}
