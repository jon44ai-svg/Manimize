import { formatPricePerMillion } from "./eta";
import type { OpenRouterRoutingSettings } from "./routing";
import type { UpstreamEndpoint } from "./types";

export function EndpointCard(props: {
  readonly endpoint: UpstreamEndpoint;
  readonly pinned: boolean;
  readonly only: boolean;
  readonly ignored: boolean;
  onTogglePin(): void;
  onToggleOnly(): void;
  onToggleIgnore(): void;
}) {
  const { endpoint } = props;
  const latency = endpoint.latencyMs?.p50 ?? null;
  const throughput = endpoint.throughputTokPerSec?.p50 ?? null;
  const hasStats = latency !== null || throughput !== null || endpoint.uptimeLast30m !== null;
  return (
    <article className="model-intel-card" data-testid={`upstream-${endpoint.slug}`}>
      <div className="model-intel-card-head">
        <span className="model-intel-model-id">
          {endpoint.providerName} · {endpoint.slug}
        </span>
        <button
          type="button"
          data-testid={`routing-pin-${endpoint.slug}`}
          aria-pressed={props.pinned}
          onClick={props.onTogglePin}
        >
          {props.pinned ? "Pinned" : "Pin"}
        </button>
        <button
          type="button"
          data-testid={`routing-only-${endpoint.slug}`}
          aria-pressed={props.only}
          onClick={props.onToggleOnly}
        >
          {props.only ? "Only ✓" : "Only"}
        </button>
        <button
          type="button"
          data-testid={`routing-ignore-${endpoint.slug}`}
          aria-pressed={props.ignored}
          onClick={props.onToggleIgnore}
        >
          {props.ignored ? "Ignored" : "Ignore"}
        </button>
      </div>
      <p className="model-intel-stats">
        in {formatPricePerMillion(endpoint.pricing.input)}/1M · out{" "}
        {formatPricePerMillion(endpoint.pricing.output)}/1M
        {endpoint.quantization !== null ? ` · quant ${endpoint.quantization}` : " · quant unknown"}
        {endpoint.status !== null && endpoint.status !== 0 ? " · degraded" : ""}
      </p>
      <p className="model-intel-stats">
        {hasStats
          ? `provider-reported (30m): uptime ${endpoint.uptimeLast30m?.toFixed(1) ?? "—"}% · ` +
            `latency p50 ${latency === null ? "—" : `${Math.round(latency)}ms`} · ` +
            `throughput p50 ${throughput === null ? "—" : `${Math.round(throughput)} tok/s`}`
          : "stats unavailable from OpenRouter for this endpoint"}
      </p>
    </article>
  );
}

export function RoutingFilters(props: {
  readonly settings: OpenRouterRoutingSettings;
  onToggle(
    key: "pinnedProviders" | "onlyProviders" | "ignoreProviders" | "quantizations",
    slug: string,
  ): void;
}) {
  const { settings } = props;
  return (
    <>
      <div className="model-intel-row" data-testid="routing-quantizations">
        <span>Quantization:</span>
        {["fp8", "bf16", "fp16", "int8", "int4"].map((quant) => (
          <button
            key={quant}
            type="button"
            data-testid={`routing-quant-${quant}`}
            aria-pressed={settings.quantizations.includes(quant)}
            onClick={() => props.onToggle("quantizations", quant)}
          >
            {settings.quantizations.includes(quant) ? `${quant} ✓` : quant}
          </button>
        ))}
      </div>
      {(settings.onlyProviders.length > 0 || settings.ignoreProviders.length > 0) && (
        <p className="model-intel-note" data-testid="routing-only-ignore">
          {settings.onlyProviders.length > 0 ? `Only: ${settings.onlyProviders.join(", ")}. ` : ""}
          {settings.ignoreProviders.length > 0
            ? `Ignoring: ${settings.ignoreProviders.join(", ")}.`
            : ""}
        </p>
      )}
    </>
  );
}
