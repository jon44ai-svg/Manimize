import type { ModelRow } from "./catalog";
import { FavoriteStar } from "./FavoriteStar";
import type { ModelRef } from "./types";
import type { ModelIntel } from "./useModelIntel";

interface ProviderMenuRow {
  readonly id: string;
  readonly name: string;
  readonly requiresKey: boolean;
  readonly selected: boolean;
}

export interface ModelMenuSectionsProps {
  readonly favorites: readonly ModelRef[];
  readonly favoritesOnly: boolean;
  readonly providerId: string;
  readonly providerModel: string;
  readonly providerRows: readonly ProviderMenuRow[];
  /** Key state of the selected provider, e.g. "Key set ••••" (not "Needs key"). */
  readonly selectedKeyState: string;
  readonly modelRows: readonly ModelRow[];
  readonly showModels: boolean;
  readonly intel: ModelIntel;
  onPickRef(ref: ModelRef): void;
  onSelectProvider(id: string): void;
}

/** Favorites (pinned, cross-provider) + provider + model lists for ModelMenu. */
export function ModelMenuSections(props: ModelMenuSectionsProps) {
  const { intel } = props;
  const visibleFavorites = props.favorites;
  const visibleRows = props.providerRows;
  const modelRows = props.modelRows;
  const favoritesOnly = props.favoritesOnly;
  const provider = { id: props.providerId, model: props.providerModel };
  const pickRef = props.onPickRef;
  const pickModel = (model: string): void =>
    pickRef({ providerId: provider.id, providerName: provider.id, model });
  const controller = {
    selectProvider: props.onSelectProvider,
    models: props.showModels ? [1] : [],
  };
  return (
    <>
      {visibleFavorites.length > 0 && (
        <>
          <p className="model-menu-heading">★ Favorites</p>
          <div className="model-menu-list" data-testid="model-menu-favorites">
            {visibleFavorites.map((favorite) => (
              <div
                key={`${favorite.providerId}::${favorite.model}`}
                className="model-menu-model-row"
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={
                    provider.id === favorite.providerId && provider.model === favorite.model
                  }
                  onClick={() => pickRef(favorite)}
                >
                  <span className="model-menu-model-id">
                    {favorite.providerName} · {favorite.model}
                  </span>
                </button>
                <FavoriteStar modelRef={favorite} favorite onToggle={intel.toggleFavorite} />
              </div>
            ))}
          </div>
        </>
      )}
      {!favoritesOnly && (
        <>
          <p className="model-menu-heading">Provider</p>
          <div className="model-menu-list">
            {visibleRows.map((row) => (
              <button
                key={row.id}
                type="button"
                role="menuitemradio"
                aria-checked={row.selected}
                className={row.selected ? "model-menu-current" : undefined}
                onClick={() => controller.selectProvider(row.id)}
              >
                <span className="model-menu-provider-name">{row.name}</span>
                <span className="model-menu-provider-key">
                  {row.selected
                    ? props.selectedKeyState
                    : row.requiresKey
                      ? "Needs key"
                      : "No key needed"}
                </span>
              </button>
            ))}
            {visibleRows.length === 0 && <p className="model-menu-status">No providers match.</p>}
          </div>
          <p className="model-menu-status">Enable or disable providers in Settings.</p>
        </>
      )}
      <p className="model-menu-heading">Model</p>
      {controller.models.length > 0 && (
        <div className="model-menu-list model-menu-models">
          {modelRows.map((row) => (
            <div key={row.ref.model} className="model-menu-model-row">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={provider.model === row.ref.model}
                className={provider.model === row.ref.model ? "model-menu-current" : undefined}
                onClick={() => pickModel(row.ref.model)}
              >
                <span className="model-menu-model-id">{row.ref.model}</span>
              </button>
              <FavoriteStar
                modelRef={row.ref}
                favorite={row.favorite}
                onToggle={intel.toggleFavorite}
              />
            </div>
          ))}
          {modelRows.length === 0 && <p className="model-menu-status">No models match.</p>}
        </div>
      )}
    </>
  );
}
