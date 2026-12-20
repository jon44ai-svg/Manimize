import { useCallback, useRef, useState } from "react";
import { createFetchControl, describeFetchFailure, type FetchControl } from "../chat/fetchControl";
import { CATALOG_FETCH_TIMEOUT_MS } from "./config";
import { loadCachedCatalog, saveCachedCatalog, staleCacheLabel } from "./modelCache";
import { fetchOpenRouterCatalog, type FetchLike } from "./openRouterApi";
import type { CatalogModel } from "./types";

/**
 * OpenRouter catalog state: seeded from the persistent cache (labeled
 * stale), refreshed only on explicit action with progress + cancel.
 * A timeout names itself and keeps the cached catalog usable.
 */
export interface CatalogFetch {
  readonly catalog: readonly CatalogModel[];
  readonly catalogError: string | null;
  readonly fetchingCatalog: boolean;
  readonly fetchingCatalogSince: number | null;
  readonly catalogSourceLabel: string | null;
  fetchCatalog(apiKey: string | null): Promise<void>;
  cancelFetchCatalog(): void;
}

export function useCatalogFetch(fetchLike: FetchLike): CatalogFetch {
  const [cached] = useState(loadCachedCatalog);
  const [catalog, setCatalog] = useState<readonly CatalogModel[]>(cached?.models ?? []);
  const [sourceLabel, setSourceLabel] = useState<string | null>(() =>
    cached === null ? null : staleCacheLabel("catalog", cached.fetchedAt, Date.now()),
  );
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [fetchingSince, setFetchingSince] = useState<number | null>(null);
  const controlRef = useRef<FetchControl | null>(null);

  const cancelFetchCatalog = useCallback(() => controlRef.current?.cancel(), []);

  const fetchCatalog = useCallback(
    async (apiKey: string | null) => {
      if (controlRef.current !== null) return;
      const control = createFetchControl(CATALOG_FETCH_TIMEOUT_MS);
      controlRef.current = control;
      setFetchingSince(Date.now());
      setCatalogError(null);
      try {
        const models = await fetchOpenRouterCatalog(fetchLike, apiKey, control.signal);
        saveCachedCatalog(models, Date.now());
        setCatalog(models);
        setSourceLabel(null);
      } catch (error) {
        setCatalogError(
          describeFetchFailure({
            what: "OpenRouter catalog",
            timeoutMs: CATALOG_FETCH_TIMEOUT_MS,
            error,
            control,
            fallbackHint:
              "keep using the model list / manual model entry — pricing/stats stay unavailable.",
          }),
        );
      } finally {
        control.dispose();
        if (controlRef.current === control) controlRef.current = null;
        setFetchingSince(null);
      }
    },
    [fetchLike],
  );

  return {
    catalog,
    catalogError,
    fetchingCatalog: fetchingSince !== null,
    fetchingCatalogSince: fetchingSince,
    catalogSourceLabel: sourceLabel,
    fetchCatalog,
    cancelFetchCatalog,
  };
}
