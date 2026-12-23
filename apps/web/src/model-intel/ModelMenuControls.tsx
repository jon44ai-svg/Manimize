import { Picker, Toggle } from "../ui/controls";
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
        <Toggle
          testId="model-menu-favorites-only"
          label="Favorites only"
          checked={props.favoritesOnly}
          onChange={props.onFavoritesOnly}
        />
        <Picker
          testId="model-menu-sort"
          ariaLabel="Sort models"
          value={props.sort}
          options={MODEL_SORTS.map((option) => ({
            value: option,
            label: MODEL_SORT_LABELS[option],
          }))}
          onChange={(value) => props.onSort(MODEL_SORTS.find((s) => s === value) ?? "favorites")}
        />
      </div>
    </>
  );
}
