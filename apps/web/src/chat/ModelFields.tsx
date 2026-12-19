import type { SettingsPanelControllerInput } from "./settings-ui/controllerExtension";

/** Model name input (manual always works) + fetched model list chips. */
export function ModelFields({ controller }: { readonly controller: SettingsPanelControllerInput }) {
  const provider = controller.settings.provider;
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
        {controller.modelListError !== null && (
          <span className="settings-error" data-testid="model-list-error">
            {controller.modelListError}
          </span>
        )}
      </div>
      {controller.models.length > 0 && (
        <p className="settings-models-count">
          {controller.models.length} models fetched — tap one or keep typing.
        </p>
      )}
      {controller.models.length > 0 && (
        <div className="model-chips" data-testid="model-list">
          {controller.models.map((model) => (
            <button
              key={model}
              type="button"
              className="model-chip"
              aria-pressed={model === provider.model}
              onClick={() => controller.setModel(model)}
            >
              {model}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
