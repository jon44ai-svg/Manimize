import { useMemo, useState } from "react";
import { Picker, Toggle } from "../ui/controls";
import {
  buildModelRows,
  filterModelRows,
  sortModelRows,
  MODEL_SORTS,
  MODEL_SORT_LABELS,
  type ModelSort,
} from "./catalog";
import { BROWSER_CARD_LIMIT, TASK_TYPES, TASK_TYPE_LABELS, type TaskType } from "./config";
import { ModelCard } from "./ModelCard";
import { CatalogFetchRow } from "./CatalogFetchRow";
import type { ModelIntel } from "./useModelIntel";
import "./modelIntel.css";

export interface ModelBrowserProps {
  readonly providerId: string;
  readonly providerName: string;
  readonly modelIds: readonly string[];
  readonly selectedModel: string;
  readonly isOpenRouter: boolean;
  readonly intel: ModelIntel;
  resolveApiKey(): string | null;
  onPickModel(model: string): void;
}

/**
 * Model browser: compact mobile cards (ids wrap, never truncate) with
 * provider-reported pricing/context/structured support, locally measured
 * speed, and per-task ETA/cost estimates labeled with their basis.
 */
export function ModelBrowser(props: ModelBrowserProps) {
  const { intel } = props;
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ModelSort>("favorites");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [taskType, setTaskType] = useState<TaskType>("scene");
  const rows = useMemo(
    () =>
      buildModelRows({
        providerId: props.providerId,
        providerName: props.providerName,
        modelIds: props.modelIds,
        catalog: props.isOpenRouter ? intel.catalog : [],
        favorites: intel.favorites,
        localStats: intel.localStats,
      }),
    [props.providerId, props.providerName, props.modelIds, props.isOpenRouter, intel],
  );
  const visible = sortModelRows(filterModelRows(rows, query, favoritesOnly), sort, intel.favorites);
  return (
    <div className="model-intel" data-testid="model-browser">
      <p className="model-intel-heading">Model browser — pricing, speed, ETA</p>
      <div className="model-intel-controls">
        <input
          type="search"
          data-testid="model-browser-search"
          aria-label="Search models"
          placeholder="Search models"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Picker
          testId="model-browser-sort"
          ariaLabel="Sort models"
          value={sort}
          options={MODEL_SORTS.map((option) => ({
            value: option,
            label: MODEL_SORT_LABELS[option],
          }))}
          onChange={(value) => setSort(MODEL_SORTS.find((s) => s === value) ?? "favorites")}
        />
        <Picker
          testId="model-browser-task"
          ariaLabel="Task type for ETA"
          value={taskType}
          options={TASK_TYPES.map((option) => ({
            value: option,
            label: TASK_TYPE_LABELS[option],
          }))}
          onChange={(value) => setTaskType(TASK_TYPES.find((t) => t === value) ?? "scene")}
        />
        <Toggle
          testId="model-browser-favorites-only"
          label="Favorites only"
          checked={favoritesOnly}
          onChange={setFavoritesOnly}
        />
      </div>
      {props.isOpenRouter && <CatalogFetchRow intel={intel} resolveApiKey={props.resolveApiKey} />}
      {!props.isOpenRouter && (
        <p className="model-intel-note">
          Pricing/throughput stats unavailable for this provider (no catalog API wired); ETA uses
          priors + locally measured turns only.
        </p>
      )}
      {visible.length === 0 && (
        <p className="model-intel-note">
          No models to show — fetch the model list, or type a model name manually above.
        </p>
      )}
      <div className="model-intel-cards">
        {visible.slice(0, BROWSER_CARD_LIMIT).map((row) => (
          <ModelCard
            key={row.ref.model}
            row={row}
            taskType={taskType}
            selected={row.ref.model === props.selectedModel}
            intel={intel}
            onPickModel={props.onPickModel}
          />
        ))}
      </div>
      {visible.length > BROWSER_CARD_LIMIT && (
        <p className="model-intel-note">
          Showing {BROWSER_CARD_LIMIT} of {visible.length} — search to narrow.
        </p>
      )}
    </div>
  );
}
