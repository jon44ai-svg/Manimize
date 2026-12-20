import { useState } from "react";
import type { SettingsController } from "./controllerTypes";
import { chatProviderRows, filterModelNames, filterProviderRows } from "./providerVisibility";

export interface ModelMenuProps {
  readonly controller: SettingsController;
  readonly connectionLabel: string;
  /** Optional reliability warning (stream A seam); null/undefined hides it. */
  readonly reliabilityWarning?: string | null | undefined;
  onClose(): void;
}

/**
 * Compact provider/model menu body (see ModelSelector for the button).
 * Only providers enabled in Settings appear; one search box filters both
 * providers and fetched models. Model ids wrap instead of truncating.
 */
export function ModelMenu(props: ModelMenuProps) {
  const { controller } = props;
  const provider = controller.settings.provider;
  const [modelDraft, setModelDraft] = useState(provider.model);
  const [query, setQuery] = useState("");
  const enabledRows = chatProviderRows(controller.settings).filter((row) => row.enabled);
  const visibleRows = filterProviderRows(enabledRows, query);
  const visibleModels = filterModelNames(controller.models, query);
  const pickModel = (model: string): void => {
    controller.setModel(model);
    props.onClose();
  };

  return (
    <div className="model-menu" role="menu" aria-label="Provider and model">
      <p className="model-menu-status">{props.connectionLabel}</p>
      {props.reliabilityWarning !== undefined && props.reliabilityWarning !== null && (
        <p className="model-menu-warning" role="alert">
          {props.reliabilityWarning}
        </p>
      )}
      <input
        type="search"
        className="model-menu-search"
        data-testid="model-menu-search"
        aria-label="Search providers and models"
        placeholder="Search providers and models"
        value={query}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setQuery(event.target.value)}
      />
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
              {row.requiresKey ? "Needs key" : "No key needed"}
            </span>
          </button>
        ))}
        {visibleRows.length === 0 && <p className="model-menu-status">No providers match.</p>}
      </div>
      <p className="model-menu-status">Enable or disable providers in Settings.</p>
      <p className="model-menu-heading">Model</p>
      {controller.models.length > 0 && (
        <div className="model-menu-list model-menu-models">
          {visibleModels.map((model) => (
            <button
              key={model}
              type="button"
              role="menuitemradio"
              aria-checked={provider.model === model}
              className={provider.model === model ? "model-menu-current" : undefined}
              onClick={() => pickModel(model)}
            >
              <span className="model-menu-model-id">{model}</span>
            </button>
          ))}
          {visibleModels.length === 0 && <p className="model-menu-status">No models match.</p>}
        </div>
      )}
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
      </div>
      <button
        type="button"
        disabled={controller.fetchingModels}
        onClick={() => void controller.fetchModels()}
      >
        {controller.fetchingModels ? "Fetching models…" : "Fetch model list"}
      </button>
      {controller.modelListError !== null && (
        <p className="model-menu-error">{controller.modelListError}</p>
      )}
    </div>
  );
}
