import { EndpointCard, RoutingFilters } from "./EndpointCard";
import {
  buildOpenRouterRouting,
  ROUTING_STRATEGIES,
  ROUTING_STRATEGY_LABELS,
  type OpenRouterRoutingSettings,
  type RoutingStrategy,
} from "./routing";
import type { ModelIntel } from "./useModelIntel";

export interface OpenRouterRoutingPanelProps {
  readonly model: string;
  readonly intel: ModelIntel;
  resolveApiKey(): string | null;
}

function priceInput(value: string): number | null {
  const parsed = Number(value);
  return value.trim().length > 0 && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function OpenRouterRoutingPanel(props: OpenRouterRoutingPanelProps) {
  const { intel } = props;
  const settings = intel.routing;
  const update = (patch: Partial<OpenRouterRoutingSettings>): void =>
    intel.setRouting({ ...settings, ...patch });
  const toggleIn = (
    key: "pinnedProviders" | "onlyProviders" | "ignoreProviders" | "quantizations",
    slug: string,
  ): void =>
    update({
      [key]: settings[key].includes(slug)
        ? settings[key].filter((entry) => entry !== slug)
        : [...settings[key], slug],
    });
  const payload = buildOpenRouterRouting(settings);
  return (
    <div className="model-intel" data-testid="openrouter-routing">
      <p className="model-intel-heading">OpenRouter inference providers</p>
      <p className="model-intel-note">
        Choose which inference provider (Fireworks, Groq, Together, DeepInfra, …) serves this model
        behind OpenRouter: pin order, allow only, ignore, quantization, fallbacks.
      </p>
      <label className="model-intel-field">
        <span>Strategy</span>
        <select
          data-testid="routing-strategy"
          value={settings.strategy}
          onChange={(event) =>
            update({
              strategy:
                ROUTING_STRATEGIES.find((s): s is RoutingStrategy => s === event.target.value) ??
                "balanced",
            })
          }
        >
          {ROUTING_STRATEGIES.map((strategy) => (
            <option key={strategy} value={strategy}>
              {ROUTING_STRATEGY_LABELS[strategy]}
            </option>
          ))}
        </select>
      </label>
      <label className="model-intel-check">
        <input
          type="checkbox"
          data-testid="routing-allow-fallbacks"
          checked={settings.allowFallbacks}
          onChange={(event) => update({ allowFallbacks: event.target.checked })}
        />
        <span>Allow fallbacks to other inference providers</span>
      </label>
      <div className="model-intel-controls">
        <label className="model-intel-field">
          <span>Max input $/1M</span>
          <input
            data-testid="routing-max-prompt-price"
            inputMode="decimal"
            placeholder="no cap"
            value={settings.maxPromptPricePerMillion ?? ""}
            onChange={(event) =>
              update({ maxPromptPricePerMillion: priceInput(event.target.value) })
            }
          />
        </label>
        <label className="model-intel-field">
          <span>Max output $/1M</span>
          <input
            data-testid="routing-max-completion-price"
            inputMode="decimal"
            placeholder="no cap"
            value={settings.maxCompletionPricePerMillion ?? ""}
            onChange={(event) =>
              update({ maxCompletionPricePerMillion: priceInput(event.target.value) })
            }
          />
        </label>
      </div>
      <div className="model-intel-row">
        <button
          type="button"
          data-testid="routing-fetch-endpoints"
          disabled={intel.fetchingEndpoints || props.model.trim().length === 0}
          onClick={() => void intel.fetchEndpoints(props.model.trim(), props.resolveApiKey())}
        >
          {intel.fetchingEndpoints
            ? "Fetching inference providers…"
            : "Fetch inference providers for this model"}
        </button>
        {intel.endpointsError !== null && (
          <span className="model-intel-error">{intel.endpointsError}</span>
        )}
      </div>
      {settings.pinnedProviders.length > 0 && (
        <p className="model-intel-note" data-testid="routing-pinned">
          Pinned order: {settings.pinnedProviders.join(" → ")}
          {settings.allowFallbacks
            ? " (then fallbacks)"
            : " (no fallbacks — request fails if down)"}
        </p>
      )}
      <RoutingFilters settings={settings} onToggle={toggleIn} />
      <div className="model-intel-cards">
        {intel.endpoints.map((endpoint) => (
          <EndpointCard
            key={endpoint.slug}
            endpoint={endpoint}
            pinned={settings.pinnedProviders.includes(endpoint.slug)}
            only={settings.onlyProviders.includes(endpoint.slug)}
            ignored={settings.ignoreProviders.includes(endpoint.slug)}
            onTogglePin={() => toggleIn("pinnedProviders", endpoint.slug)}
            onToggleOnly={() => toggleIn("onlyProviders", endpoint.slug)}
            onToggleIgnore={() => toggleIn("ignoreProviders", endpoint.slug)}
          />
        ))}
      </div>
      <p className="model-intel-note" data-testid="routing-payload-preview">
        {payload === null
          ? "Routing payload: none (OpenRouter default routing)."
          : `Routing payload: provider=${JSON.stringify(payload)}`}
      </p>
    </div>
  );
}
