import { useState } from "react";
import { ModelBrowser } from "../model-intel/ModelBrowser";
import { OpenRouterRoutingPanel } from "../model-intel/OpenRouterRoutingPanel";
import { isOpenRouterProvider } from "../model-intel/routing";
import { TradeoffView } from "../model-intel/TradeoffView";
import type { ModelRef } from "../model-intel/types";
import { useModelIntel } from "../model-intel/useModelIntel";
import { FetchStatus } from "../ui/FetchStatus";
import { filterModelNames } from "./providerVisibility";
import type { SettingsPanelControllerInput } from "./settings-ui/controllerExtension";

/** Above this many fetched models, chips get a search filter. */
const MODEL_FILTER_THRESHOLD = 8;

/** Model name input (manual always works) + searchable fetched-model chips. */
export function ModelFields({ controller }: { readonly controller: SettingsPanelControllerInput }) {
  const provider = controller.settings.provider;
  const intel = useModelIntel();
  const openRouter = isOpenRouterProvider(provider);
  const useRef = (ref: ModelRef): void => {
    if (ref.providerId !== provider.id) controller.selectProvider(ref.providerId);
    controller.setModel(ref.model);
  };
  const [query, setQuery] = useState("");
  const visibleModels = filterModelNames(controller.models, query);
  return (
    <>
      <label className="settings-field">
        <span>Model</span>
        <input
          data-testid="model-input"
          value={provider.model}
          list="manimize-model-list"
          autoComplete="off"
          spellCheck={false}
          placeholder="Type a model name, or fetch the list"
          onChange={(event) => controller.setModel(event.target.value)}
        />
        <datalist id="manimize-model-list">
          {controller.models.map((model) => (
            <option key={model} value={model} />
          ))}
        </datalist>
      </label>
      <div className="settings-row">
        <button
          type="button"
          data-testid="model-list-fetch"
          disabled={controller.fetchingModels}
          onClick={() => void controller.fetchModels()}
        >
          {controller.fetchingModels ? "Fetching models…" : "Fetch model list"}
        </button>
        <span data-testid="model-list-error">
          <FetchStatus
            testIdPrefix="model-list-fetch"
            fetchingSince={controller.fetchingModelsSince}
            what="model list"
            error={controller.modelListError}
            sourceLabel={controller.modelListSourceLabel}
            onCancel={controller.cancelFetchModels}
            onRetry={() => void controller.fetchModels()}
          />
        </span>
      </div>
      {controller.models.length > 0 && (
        <p className="settings-models-count">
          {controller.models.length} models available — tap one or keep typing manually.
        </p>
      )}
      {controller.models.length > MODEL_FILTER_THRESHOLD && (
        <ModelSearchInput query={query} onQuery={setQuery} />
      )}
      {controller.models.length > 0 && (
        <ModelChips
          models={visibleModels}
          selectedModel={provider.model}
          onPick={controller.setModel}
        />
      )}
      <ModelBrowser
        providerId={provider.id}
        providerName={provider.name}
        modelIds={controller.models}
        selectedModel={provider.model}
        isOpenRouter={openRouter}
        intel={intel}
        resolveApiKey={controller.resolveApiKey}
        onPickModel={controller.setModel}
      />
      {openRouter && (
        <OpenRouterRoutingPanel
          model={provider.model}
          intel={intel}
          resolveApiKey={controller.resolveApiKey}
        />
      )}
      <TradeoffView intel={intel} onUseModel={useRef} />
    </>
  );
}

interface ModelChipsProps {
  readonly models: readonly string[];
  readonly selectedModel: string;
  onPick(model: string): void;
}

function ModelChips(props: ModelChipsProps) {
  if (props.models.length === 0) {
    return <p className="settings-models-count">No models match.</p>;
  }
  return (
    <div className="model-chips" data-testid="model-list">
      {props.models.map((model) => (
        <button
          key={model}
          type="button"
          className="model-chip"
          aria-pressed={model === props.selectedModel}
          onClick={() => props.onPick(model)}
        >
          {model}
        </button>
      ))}
    </div>
  );
}

function ModelSearchInput(props: { readonly query: string; onQuery(query: string): void }) {
  return (
    <input
      type="search"
      className="provider-search"
      data-testid="model-list-search"
      aria-label="Search fetched models"
      placeholder="Search fetched models"
      value={props.query}
      autoComplete="off"
      spellCheck={false}
      onChange={(event) => props.onQuery(event.target.value)}
    />
  );
}
