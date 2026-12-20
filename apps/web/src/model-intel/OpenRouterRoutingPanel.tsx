import { EndpointCard } from "./EndpointCard";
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

/**
 * OpenRouter upstream provider choice: per-model endpoint list with
 * provider-reported pricing/uptime/latency/throughput, pin order, sort
 * strategy, fallbacks, max-price cap. Settings persist locally; the
 * payload preview is exactly buildOpenRouterRouting(settings).
 */
export function OpenRouterRoutingPanel(props: OpenRouterRoutingPanelProps) {
  const { intel } = props;
  const settings = intel.routing;
  const update = (patch: Partial<OpenRouterRoutingSettings>): void =>
    intel.setRouting({ ...settings, ...patch });
  const togglePin = (slug: string): void =>
    update({
      pinnedProviders: settings.pinnedProviders.includes(slug)
        ? settings.pinnedProviders.filter((pinned) => pinned !== slug)
        : [...settings.pinnedProviders, slug],
    });
  const payload = buildOpenRouterRouting(settings);
  return (
    <div className="model-intel" data-testid="openrouter-routing">
      <p className="model-intel-heading">OpenRouter provider routing</p>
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
        <span>Allow fallbacks to other providers</span>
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
            ? "Fetching providers…"
            : "Fetch upstream providers for this model"}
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
      <div className="model-intel-cards">
        {intel.endpoints.map((endpoint) => (
          <EndpointCard
            key={endpoint.slug}
            endpoint={endpoint}
            pinned={settings.pinnedProviders.includes(endpoint.slug)}
            onTogglePin={() => togglePin(endpoint.slug)}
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
