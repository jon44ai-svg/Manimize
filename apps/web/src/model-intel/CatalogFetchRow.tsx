import { FetchStatus } from "../ui/FetchStatus";
import type { ModelIntel } from "./useModelIntel";

/** Catalog fetch/refresh row: progress + cancel, named error + retry, stale label. */
export function CatalogFetchRow(props: {
  readonly intel: ModelIntel;
  resolveApiKey(): string | null;
}) {
  const { intel } = props;
  return (
    <div className="model-intel-row">
      <button
        type="button"
        data-testid="model-browser-fetch-catalog"
        disabled={intel.fetchingCatalog}
        onClick={() => void intel.fetchCatalog(props.resolveApiKey())}
      >
        {intel.fetchingCatalog
          ? "Fetching catalog…"
          : intel.catalog.length === 0
            ? "Fetch OpenRouter catalog (pricing)"
            : "Refresh OpenRouter catalog (pricing)"}
      </button>
      <FetchStatus
        testIdPrefix="catalog-fetch"
        fetchingSince={intel.fetchingCatalogSince}
        what="OpenRouter catalog"
        error={intel.catalogError}
        sourceLabel={intel.catalogSourceLabel}
        onCancel={intel.cancelFetchCatalog}
        onRetry={() => void intel.fetchCatalog(props.resolveApiKey())}
      />
    </div>
  );
}
