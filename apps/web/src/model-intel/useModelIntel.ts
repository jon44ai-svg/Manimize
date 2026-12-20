import { useCallback, useEffect, useState } from "react";
import { platformFetch } from "../platform/index";
import { loadFavorites, saveFavorites, toggleFavorite } from "./favorites";
import { loadLocalStats, type LocalStatsStore } from "./localStats";
import { fetchOpenRouterCatalog, fetchUpstreamEndpoints, type FetchLike } from "./openRouterApi";
import {
  loadRoutingSettings,
  saveRoutingSettings,
  type OpenRouterRoutingSettings,
} from "./routing";
import type { CatalogModel, ModelRef, UpstreamEndpoint } from "./types";

/**
 * Shared model-intelligence state for selector + settings: favorites,
 * OpenRouter routing settings, catalog/endpoints fetch, local stats.
 * Each mount loads from the localStorage sidecars; writes persist
 * immediately. Catalog/endpoints fetch only on explicit action.
 */

export interface ModelIntel {
  readonly favorites: readonly ModelRef[];
  toggleFavorite(ref: ModelRef): void;
  readonly routing: OpenRouterRoutingSettings;
  setRouting(settings: OpenRouterRoutingSettings): void;
  readonly catalog: readonly CatalogModel[];
  readonly catalogError: string | null;
  readonly fetchingCatalog: boolean;
  fetchCatalog(apiKey: string | null): Promise<void>;
  readonly endpoints: readonly UpstreamEndpoint[];
  readonly endpointsError: string | null;
  readonly fetchingEndpoints: boolean;
  fetchEndpoints(modelId: string, apiKey: string | null): Promise<void>;
  readonly localStats: LocalStatsStore;
  refreshLocalStats(): void;
}

const fetchLike: FetchLike = (input, init) => platformFetch(input, init);

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useModelIntel(): ModelIntel {
  const [favorites, setFavorites] = useState<readonly ModelRef[]>(() => loadFavorites());
  const [routing, setRoutingState] = useState<OpenRouterRoutingSettings>(() =>
    loadRoutingSettings(),
  );
  const [catalog, setCatalog] = useState<readonly CatalogModel[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [fetchingCatalog, setFetchingCatalog] = useState(false);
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

  const fetchCatalog = useCallback(async (apiKey: string | null) => {
    setFetchingCatalog(true);
    setCatalogError(null);
    try {
      setCatalog(await fetchOpenRouterCatalog(fetchLike, apiKey));
    } catch (error) {
      setCatalogError(`Catalog unavailable: ${errorText(error)} Pricing/stats unavailable.`);
    } finally {
      setFetchingCatalog(false);
    }
  }, []);

  const fetchEndpoints = useCallback(async (modelId: string, apiKey: string | null) => {
    setFetchingEndpoints(true);
    setEndpointsError(null);
    try {
      setEndpoints(await fetchUpstreamEndpoints(fetchLike, modelId, apiKey));
    } catch (error) {
      setEndpoints([]);
      setEndpointsError(`Upstream stats unavailable: ${errorText(error)}`);
    } finally {
      setFetchingEndpoints(false);
    }
  }, []);

  const refreshLocalStats = useCallback(() => setLocalStats(loadLocalStats()), []);

  return {
    favorites,
    toggleFavorite: toggle,
    routing,
    setRouting,
    catalog,
    catalogError,
    fetchingCatalog,
    fetchCatalog,
    endpoints,
    endpointsError,
    fetchingEndpoints,
    fetchEndpoints,
    localStats,
    refreshLocalStats,
  };
}
