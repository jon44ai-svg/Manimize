import { MODEL_SORTS, MODEL_SORT_LABELS, type ModelSort } from "./catalog";
import "./modelIntel.css";

export interface ModelMenuControlsProps {
  readonly query: string;
  readonly favoritesOnly: boolean;
  readonly sort: ModelSort;
  onQuery(query: string): void;
  onFavoritesOnly(value: boolean): void;
  onSort(sort: ModelSort): void;
}

/** Search + favorites-only + sort controls for the model menu. */
export function ModelMenuControls(props: ModelMenuControlsProps) {
  return (
    <>
      <input
        type="search"
        className="model-menu-search"
        data-testid="model-menu-search"
        aria-label="Search providers and models"
        placeholder="Search providers and models"
        value={props.query}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => props.onQuery(event.target.value)}
      />
      <div className="model-menu-controls">
        <label className="model-menu-check">
          <input
            type="checkbox"
            data-testid="model-menu-favorites-only"
            checked={props.favoritesOnly}
            onChange={(event) => props.onFavoritesOnly(event.target.checked)}
          />
          <span>Favorites only</span>
        </label>
        <select
          data-testid="model-menu-sort"
          aria-label="Sort models"
          value={props.sort}
          onChange={(event) =>
            props.onSort(MODEL_SORTS.find((s) => s === event.target.value) ?? "favorites")
          }
        >
          {MODEL_SORTS.map((option) => (
            <option key={option} value={option}>
              {MODEL_SORT_LABELS[option]}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
