import { useCallback, useRef, useState } from "react";
import { createLlmClient, type ProviderConfig } from "@manimize/llm";
import { OPENROUTER_SHORTLIST } from "../model-intel/config";
import {
  loadCachedModelList,
  saveCachedModelList,
  staleCacheLabel,
} from "../model-intel/modelCache";
import { platformFetch } from "../platform/index";
import { MODEL_LIST_TIMEOUT_MS, OPENROUTER_PROVIDER_ID } from "./config";
import { scrubSecrets } from "./errors";
import { createFetchControl, describeFetchFailure, type FetchControl } from "./fetchControl";

/** Where the visible model list came from; never presented as live when it is not. */
export type ModelListSource = "live" | "cache" | "built-in" | "none";

export interface ModelListController {
  readonly models: readonly string[];
  readonly modelListError: string | null;
  readonly fetchingModels: boolean;
  /** Epoch ms the in-flight fetch started (progress display); null when idle. */
  readonly fetchingModelsSince: number | null;
  readonly modelListSource: ModelListSource;
  /** Stale/built-in provenance label; null for a live list. */
  readonly modelListSourceLabel: string | null;
  fetchModels(): Promise<void>;
  cancelFetchModels(): void;
  /** Provider changed: reseed from that provider's cache/shortlist. */
  resetModels(provider?: ProviderConfig): void;
}

interface SeededList {
  readonly models: readonly string[];
  readonly source: ModelListSource;
  readonly fetchedAt: number | null;
}

/** Cache first, then the built-in OpenRouter shortlist, else empty. */
export function seedModelList(provider: ProviderConfig): SeededList {
  const cached = loadCachedModelList(provider.id, provider.baseUrl);
  if (cached !== null)
    return { models: cached.models, source: "cache", fetchedAt: cached.fetchedAt };
  if (provider.id === OPENROUTER_PROVIDER_ID) {
    return { models: OPENROUTER_SHORTLIST, source: "built-in", fetchedAt: null };
  }
  return { models: [], source: "none", fetchedAt: null };
}

function sourceLabel(seed: SeededList): string | null {
  if (seed.source === "cache" && seed.fetchedAt !== null) {
    return staleCacheLabel("model list", seed.fetchedAt, Date.now());
  }
  if (seed.source === "built-in") {
    return "Built-in shortlist (not fetched yet) — fetch the model list to refresh.";
  }
  return null;
}

/**
 * Model discovery via the provider's list endpoint. Startup/provider
 * switch seeds from the persistent cache or built-in shortlist so the
 * picker is never empty while a fetch runs; manual entry always works.
 */
export function useModelList(
  getProvider: () => ProviderConfig,
  getApiKey: () => string | null,
): ModelListController {
  const [seed, setSeed] = useState<SeededList>(() => seedModelList(getProvider()));
  const [modelListError, setModelListError] = useState<string | null>(null);
  const [fetchingSince, setFetchingSince] = useState<number | null>(null);
  const controlRef = useRef<FetchControl | null>(null);

  const resetModels = useCallback(
    (provider?: ProviderConfig) => {
      controlRef.current?.cancel();
      setSeed(seedModelList(provider ?? getProvider()));
      setModelListError(null);
    },
    [getProvider],
  );

  const cancelFetchModels = useCallback(() => controlRef.current?.cancel(), []);

  const fetchModels = useCallback(async () => {
    if (controlRef.current !== null) return;
    const provider = getProvider();
    const control = createFetchControl(MODEL_LIST_TIMEOUT_MS);
    controlRef.current = control;
    setFetchingSince(Date.now());
    setModelListError(null);
    try {
      const result: unknown = await createLlmClient().listModels({
        provider,
        apiKey: getApiKey(),
        signal: control.signal,
        fetchFn: platformFetch,
      });
      const list = Array.isArray(result)
        ? result.filter((item): item is string => typeof item === "string" && item.length > 0)
        : [];
      if (list.length === 0) {
        setModelListError("Provider returned no models — type a model name manually below.");
      } else {
        const fetchedAt = Date.now();
        saveCachedModelList(provider.id, provider.baseUrl, list, fetchedAt);
        setSeed({ models: list, source: "live", fetchedAt });
      }
    } catch (error) {
      const message = describeFetchFailure({
        what: `${provider.name} model list`,
        timeoutMs: MODEL_LIST_TIMEOUT_MS,
        error,
        control,
        fallbackHint: "type a model name manually below (the list above still works).",
      });
      setModelListError(scrubSecrets(message, [getApiKey()]));
    } finally {
      control.dispose();
      if (controlRef.current === control) controlRef.current = null;
      setFetchingSince(null);
    }
  }, [getProvider, getApiKey]);

  return {
    models: seed.models,
    modelListError,
    fetchingModels: fetchingSince !== null,
    fetchingModelsSince: fetchingSince,
    modelListSource: seed.source,
    modelListSourceLabel: sourceLabel(seed),
    fetchModels,
    cancelFetchModels,
    resetModels,
  };
}
