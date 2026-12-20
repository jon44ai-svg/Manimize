import { useState } from "react";
import { buildModelRows, sortModelRows, type ModelSort } from "../model-intel/catalog";
import { FavoriteStar } from "../model-intel/FavoriteStar";
import { isFavorite } from "../model-intel/favorites";
import { ModelMenuControls } from "../model-intel/ModelMenuControls";
import { ModelMenuSections } from "../model-intel/ModelMenuSections";
import { isOpenRouterProvider } from "../model-intel/routing";
import type { ModelRef } from "../model-intel/types";
import { useModelIntel } from "../model-intel/useModelIntel";
import type { SettingsController } from "./controllerTypes";
import { FetchStatus } from "../ui/FetchStatus";
import {
  chatProviderRows,
  filterModelNames,
  filterProviderRows,
  keyStateLabel,
} from "./providerVisibility";

export interface ModelMenuProps {
  readonly controller: SettingsController;
  readonly connectionLabel: string;
  /** Optional reliability warning (stream A seam); null/undefined hides it. */
  readonly reliabilityWarning?: string | null | undefined;
  onClose(): void;
}

/**
 * Compact provider/model menu (see ModelSelector for the button). Only
 * providers enabled in Settings appear; favorites pin to the top across
 * providers; one search filters providers, favorites and models; model
 * sort by favorites/price/speed (price needs the OpenRouter catalog,
 * speed is locally measured — unknown sorts last). Ids wrap.
 */
export function ModelMenu(props: ModelMenuProps) {
  const { controller } = props;
  const provider = controller.settings.provider;
  const intel = useModelIntel();
  const [modelDraft, setModelDraft] = useState(provider.model);
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sort, setSort] = useState<ModelSort>("favorites");
  const enabledRows = chatProviderRows(controller.settings).filter((row) => row.enabled);
  const visibleRows = filterProviderRows(enabledRows, query);
  const needle = query.trim().toLowerCase();
  const visibleFavorites = intel.favorites.filter(
    (favorite) =>
      needle.length === 0 ||
      favorite.model.toLowerCase().includes(needle) ||
      favorite.providerName.toLowerCase().includes(needle),
  );
  const modelRows = sortModelRows(
    buildModelRows({
      providerId: provider.id,
      providerName: provider.name,
      modelIds: filterModelNames(controller.models, query),
      catalog: isOpenRouterProvider(provider) ? intel.catalog : [],
      favorites: intel.favorites,
      localStats: intel.localStats,
    }).filter((row) => !favoritesOnly || row.favorite),
    sort,
    intel.favorites,
  );
  const pickRef = (ref: ModelRef): void => {
    if (ref.providerId !== provider.id) controller.selectProvider(ref.providerId);
    controller.setModel(ref.model);
    props.onClose();
  };
  const pickModel = (model: string): void =>
    pickRef({ providerId: provider.id, providerName: provider.name, model });
  const draftRef: ModelRef = {
    providerId: provider.id,
    providerName: provider.name,
    model: modelDraft.trim(),
  };

  return (
    <div className="model-menu" role="menu" aria-label="Provider and model">
      <p className="model-menu-status">{props.connectionLabel}</p>
      {props.reliabilityWarning !== undefined && props.reliabilityWarning !== null && (
        <p className="model-menu-warning" role="alert">
          {props.reliabilityWarning}
        </p>
      )}
      <ModelMenuControls
        query={query}
        favoritesOnly={favoritesOnly}
        sort={sort}
        onQuery={setQuery}
        onFavoritesOnly={setFavoritesOnly}
        onSort={setSort}
      />
      <ModelMenuSections
        favorites={visibleFavorites}
        favoritesOnly={favoritesOnly}
        providerId={provider.id}
        providerModel={provider.model}
        providerRows={visibleRows}
        selectedKeyState={keyStateLabel(
          provider.requiresKey,
          controller.hasSavedKey || controller.keyDraft.length > 0,
        )}
        modelRows={modelRows}
        showModels={controller.models.length > 0}
        intel={intel}
        onPickRef={pickRef}
        onSelectProvider={controller.selectProvider}
      />
      <div className="model-menu-row">
        <input
          data-testid="model-selector-input"
          aria-label="Model name"
          value={modelDraft}
          placeholder="Type a model name"
          onChange={(event) => setModelDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && modelDraft.trim().length > 0) {
              pickModel(modelDraft.trim());
            }
          }}
        />
        <button
          type="button"
          disabled={modelDraft.trim().length === 0}
          onClick={() => pickModel(modelDraft.trim())}
        >
          Use
        </button>
        {modelDraft.trim().length > 0 && (
          <FavoriteStar
            modelRef={draftRef}
            favorite={isFavorite(intel.favorites, draftRef)}
            onToggle={intel.toggleFavorite}
          />
        )}
      </div>
      <button
        type="button"
        disabled={controller.fetchingModels}
        onClick={() => void controller.fetchModels()}
      >
        {controller.fetchingModels ? "Fetching models…" : "Fetch model list"}
      </button>
      <FetchStatus
        testIdPrefix="model-menu-fetch"
        fetchingSince={controller.fetchingModelsSince}
        what="model list"
        error={controller.modelListError}
        sourceLabel={controller.modelListSourceLabel}
        onCancel={controller.cancelFetchModels}
        onRetry={() => void controller.fetchModels()}
      />
    </div>
  );
}
