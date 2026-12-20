import { formatPricePerMillion } from "./eta";
import type { UpstreamEndpoint } from "./types";

export function EndpointCard(props: {
  readonly endpoint: UpstreamEndpoint;
  readonly pinned: boolean;
  onTogglePin(): void;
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
      </div>
      <p className="model-intel-stats">
        in {formatPricePerMillion(endpoint.pricing.input)}/1M · out{" "}
        {formatPricePerMillion(endpoint.pricing.output)}/1M
        {endpoint.quantization !== null ? ` · ${endpoint.quantization}` : ""}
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
