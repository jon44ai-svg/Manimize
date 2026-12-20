import { useCallback, useEffect, useState } from "react";
import { createFetchControl, describeFetchFailure } from "../chat/fetchControl";
import { platformFetch } from "../platform/index";
import { ENDPOINTS_FETCH_TIMEOUT_MS } from "./config";
import { useCatalogFetch, type CatalogFetch } from "./useCatalogFetch";
import { loadFavorites, saveFavorites, toggleFavorite } from "./favorites";
import { loadLocalStats, type LocalStatsStore } from "./localStats";
import { fetchUpstreamEndpoints, type FetchLike } from "./openRouterApi";
import {
  loadRoutingSettings,
  saveRoutingSettings,
  type OpenRouterRoutingSettings,
} from "./routing";
import type { ModelRef, UpstreamEndpoint } from "./types";

/**
 * Shared model-intelligence state for selector + settings: favorites,
 * OpenRouter routing settings, catalog/endpoints fetch, local stats.
 * Each mount loads from the localStorage sidecars; writes persist
 * immediately. Catalog/endpoints fetch only on explicit action.
 */

export interface ModelIntel extends CatalogFetch {
  readonly favorites: readonly ModelRef[];
  toggleFavorite(ref: ModelRef): void;
  readonly routing: OpenRouterRoutingSettings;
  setRouting(settings: OpenRouterRoutingSettings): void;
  readonly endpoints: readonly UpstreamEndpoint[];
  readonly endpointsError: string | null;
  readonly fetchingEndpoints: boolean;
  fetchEndpoints(modelId: string, apiKey: string | null): Promise<void>;
  readonly localStats: LocalStatsStore;
  refreshLocalStats(): void;
}

const fetchLike: FetchLike = (input, init) => platformFetch(input, init);

export function useModelIntel(): ModelIntel {
  const [favorites, setFavorites] = useState<readonly ModelRef[]>(() => loadFavorites());
  const [routing, setRoutingState] = useState<OpenRouterRoutingSettings>(() =>
    loadRoutingSettings(),
  );
  const catalogFetch = useCatalogFetch(fetchLike);
  const [endpoints, setEndpoints] = useState<readonly UpstreamEndpoint[]>([]);
  const [endpointsError, setEndpointsError] = useState<string | null>(null);
  const [fetchingEndpoints, setFetchingEndpoints] = useState(false);
  const [localStats, setLocalStats] = useState<LocalStatsStore>(() => loadLocalStats());

  // Another mount (selector vs settings) may have changed favorites.
  useEffect(() => {
    const onStorage = (): void => {
      setFavorites(loadFavorites());
      setRoutingState(loadRoutingSettings());
      setLocalStats(loadLocalStats());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback((ref: ModelRef) => {
    setFavorites((prev) => {
      const next = toggleFavorite(prev, ref);
      saveFavorites(next);
      return next;
    });
  }, []);

  const setRouting = useCallback((settings: OpenRouterRoutingSettings) => {
    saveRoutingSettings(settings);
    setRoutingState(settings);
  }, []);

  const fetchEndpoints = useCallback(async (modelId: string, apiKey: string | null) => {
    setFetchingEndpoints(true);
    setEndpointsError(null);
    const control = createFetchControl(ENDPOINTS_FETCH_TIMEOUT_MS);
    try {
      setEndpoints(await fetchUpstreamEndpoints(fetchLike, modelId, apiKey, control.signal));
    } catch (error) {
      setEndpoints([]);
      setEndpointsError(
        describeFetchFailure({
          what: "Upstream endpoint stats",
          timeoutMs: ENDPOINTS_FETCH_TIMEOUT_MS,
          error,
          control,
          fallbackHint: "routing still works with the defaults below.",
        }),
      );
    } finally {
      control.dispose();
      setFetchingEndpoints(false);
    }
  }, []);

  const refreshLocalStats = useCallback(() => setLocalStats(loadLocalStats()), []);

  return {
    ...catalogFetch,
    favorites,
    toggleFavorite: toggle,
    routing,
    setRouting,
    endpoints,
    endpointsError,
    fetchingEndpoints,
    fetchEndpoints,
    localStats,
    refreshLocalStats,
  };
}
