import { useState } from "react";
import { PROVIDER_PRESETS, type ProviderConfig } from "@manimize/llm";
import { CUSTOM_PROVIDER_ID } from "./config";
import type { SettingsController } from "./controllerTypes";

export interface ModelMenuProps {
  readonly controller: SettingsController;
  readonly connectionLabel: string;
  onClose(): void;
}

/** Compact provider/model menu body (see ModelSelector for the button). */
export function ModelMenu(props: ModelMenuProps) {
  const { controller } = props;
  const provider = controller.settings.provider;
  const [modelDraft, setModelDraft] = useState(provider.model);
  const pickModel = (model: string): void => {
    controller.setModel(model);
    props.onClose();
  };

  return (
    <div className="model-menu" role="menu" aria-label="Provider and model">
      <p className="model-menu-status">{props.connectionLabel}</p>
      <p className="model-menu-heading">Provider</p>
      <div className="model-menu-list">
        {PROVIDER_PRESETS.map((preset: ProviderConfig) => (
          <button
            key={preset.id}
            type="button"
            role="menuitemradio"
            aria-checked={provider.id === preset.id}
            className={provider.id === preset.id ? "model-menu-current" : undefined}
            onClick={() => controller.selectProvider(preset.id)}
          >
            {preset.name}
          </button>
        ))}
        <button
          type="button"
          role="menuitemradio"
          aria-checked={provider.id === CUSTOM_PROVIDER_ID}
          className={provider.id === CUSTOM_PROVIDER_ID ? "model-menu-current" : undefined}
          onClick={() => controller.selectProvider(CUSTOM_PROVIDER_ID)}
        >
          {provider.id === CUSTOM_PROVIDER_ID ? provider.name : "Custom provider…"}
        </button>
      </div>
      <p className="model-menu-heading">Model</p>
      {controller.models.length > 0 && (
        <div className="model-menu-list model-menu-models">
          {controller.models.map((model) => (
            <button
              key={model}
              type="button"
              role="menuitemradio"
              aria-checked={provider.model === model}
              className={provider.model === model ? "model-menu-current" : undefined}
              onClick={() => pickModel(model)}
            >
              {model}
            </button>
          ))}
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
