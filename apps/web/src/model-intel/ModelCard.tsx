import type { ModelRow } from "./catalog";
import { TASK_TYPE_LABELS, type TaskType } from "./config";
import { estimateTask, formatPricePerMillion, formatSeconds, formatTokens, formatUsd } from "./eta";
import { FavoriteStar } from "./FavoriteStar";
import { samplesFor } from "./localStats";
import { observedFailureWarning } from "./pareto";
import type { ModelIntel } from "./useModelIntel";

export function ModelCard(props: {
  readonly row: ModelRow;
  readonly taskType: TaskType;
  readonly selected: boolean;
  readonly intel: ModelIntel;
  onPickModel(model: string): void;
}) {
  const { row, intel } = props;
  const estimate = estimateTask({
    taskType: props.taskType,
    pricing: row.pricing,
    samples: samplesFor(intel.localStats, row.ref.providerId, row.ref.model, props.taskType),
  });
  const warning = observedFailureWarning(row.ref.model);
  const structured =
    row.catalog === null || row.catalog.structuredSupport === null
      ? "structured: unknown"
      : row.catalog.structuredSupport
        ? "structured: yes"
        : "structured: no";
  return (
    <article
      className={props.selected ? "model-intel-card model-intel-card-selected" : "model-intel-card"}
      data-testid={`model-card-${row.ref.model}`}
    >
      <div className="model-intel-card-head">
        <span className="model-intel-model-id">{row.ref.model}</span>
        <FavoriteStar modelRef={row.ref} favorite={row.favorite} onToggle={intel.toggleFavorite} />
      </div>
      {row.catalog !== null && row.catalog.name !== row.ref.model && (
        <p className="model-intel-note">{row.catalog.name}</p>
      )}
      <p className="model-intel-stats">
        in {formatPricePerMillion(row.pricing.input)}/1M · out{" "}
        {formatPricePerMillion(row.pricing.output)}/1M · cache read{" "}
        {formatPricePerMillion(row.pricing.cacheRead)}/1M · cache write{" "}
        {formatPricePerMillion(row.pricing.cacheWrite)}/1M · reasoning{" "}
        {formatPricePerMillion(row.pricing.reasoning)}/1M
      </p>
      <p className="model-intel-stats">
        context {formatTokens(row.catalog?.contextLength ?? null)} · max out{" "}
        {formatTokens(row.catalog?.maxCompletionTokens ?? null)} · {structured}
      </p>
      <p className="model-intel-stats">
        {row.localThroughputTokPerSec === null
          ? "local speed: no measured turns yet"
          : `local speed: ${Math.round(row.localThroughputTokPerSec)} tok/s (locally measured, n=${row.localSampleSize})`}
      </p>
      <p className="model-intel-stats" data-testid={`model-eta-${row.ref.model}`}>
        {TASK_TYPE_LABELS[props.taskType]} estimate: {formatSeconds(estimate.etaSecondsP50)}–
        {formatSeconds(estimate.etaSecondsP90)}, {formatUsd(estimate.costUsdP50)}–
        {formatUsd(estimate.costUsdP90)} (p50–p90, {estimate.basis}, n={estimate.sampleSize})
      </p>
      {warning !== null && <p className="model-intel-warning">{warning}</p>}
      <button type="button" onClick={() => props.onPickModel(row.ref.model)}>
        {props.selected ? "Selected" : "Use this model"}
      </button>
    </article>
  );
}
