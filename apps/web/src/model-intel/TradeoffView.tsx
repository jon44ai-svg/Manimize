import { useMemo, useState } from "react";
import { formatUsd } from "./eta";
import { summarizeEval } from "./evalScoring";
import {
  loadEvalResults,
  mergeEvalResults,
  parseEvalResults,
  saveEvalResults,
} from "./evalResults";
import { EVAL_CATEGORIES, type EvalCategory, type EvalResultRecord } from "./evalTypes";
import { paretoFrontier, recommendFromEval, seedGuidanceFor } from "./pareto";
import { RecommendationCard } from "./RecommendationCard";
import type { ModelRef } from "./types";
import type { ModelIntel } from "./useModelIntel";

export interface TradeoffViewProps {
  readonly intel: ModelIntel;
  /** Apply a recommendation: switch provider (when known) + model. */
  onUseModel(ref: ModelRef): void;
}

/**
 * Best-model-per-task tradeoff view. With eval records imported it shows
 * the per-category Pareto frontier (success vs cost vs time) and a
 * data-backed recommendation; without them it shows seed guidance
 * labeled UNVERIFIED. Import accepts scripts/eval100.ts output.
 */
export function TradeoffView(props: TradeoffViewProps) {
  const [records, setRecords] = useState<readonly EvalResultRecord[]>(() => loadEvalResults());
  const [category, setCategory] = useState<EvalCategory | "all">("all");
  const [importError, setImportError] = useState<string | null>(null);
  const summaries = useMemo(() => summarizeEval(records, category), [records, category]);
  const frontier = useMemo(() => paretoFrontier(summaries), [summaries]);
  const recommendation = useMemo(() => recommendFromEval(summaries), [summaries]);
  const seed = seedGuidanceFor(category);

  const importFile = async (file: File): Promise<void> => {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const incoming = parseEvalResults(parsed);
      if (incoming.length === 0) {
        setImportError("No eval records found in that file.");
        return;
      }
      const merged = mergeEvalResults(records, incoming);
      saveEvalResults(merged);
      setRecords(merged);
      setImportError(null);
    } catch {
      setImportError("Could not parse that file as eval results JSON.");
    }
  };

  return (
    <div className="model-intel" data-testid="tradeoff-view">
      <p className="model-intel-heading">Best model per task — tradeoffs</p>
      <div className="model-intel-controls">
        <select
          data-testid="tradeoff-category"
          aria-label="Eval category"
          value={category}
          onChange={(event) =>
            setCategory(EVAL_CATEGORIES.find((c) => c === event.target.value) ?? "all")
          }
        >
          <option value="all">All 110 tasks</option>
          {EVAL_CATEGORIES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <label className="model-intel-check">
          <span>Import eval results</span>
          <input
            type="file"
            accept="application/json"
            data-testid="tradeoff-import"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file !== undefined) void importFile(file);
            }}
          />
        </label>
      </div>
      {importError !== null && <p className="model-intel-error">{importError}</p>}
      {records.length === 0 && (
        <p className="model-intel-warning" data-testid="tradeoff-seed">
          {seed.guidance}
        </p>
      )}
      {recommendation !== null && (
        <RecommendationCard
          recommendation={recommendation}
          intel={props.intel}
          onUseModel={props.onUseModel}
        />
      )}
      {summaries.length > 0 && (
        <div className="model-intel-cards" data-testid="tradeoff-table">
          {summaries.map((summary) => (
            <article
              key={`${summary.providerId}::${summary.model}`}
              className="model-intel-card"
              data-testid={`tradeoff-row-${summary.model}`}
            >
              <p className="model-intel-model-id">
                {summary.providerId} · {summary.model}
                {frontier.includes(summary) ? " · Pareto frontier" : ""}
              </p>
              <p className="model-intel-stats">
                success {Math.round(summary.successRate * 100)}% · first-try{" "}
                {Math.round(summary.firstTryRate * 100)}% · repairs {summary.meanRepairs.toFixed(2)}
                /task · {formatUsd(summary.meanCostUsd)}/task ·{" "}
                {(summary.meanWallMs / 1_000).toFixed(1)}s mean · n={summary.tasks}
              </p>
            </article>
          ))}
        </div>
      )}
      <p className="model-intel-note">
        No eval data yet for a model means no claim about it. Run{" "}
        <code>bun scripts/eval100.ts --dry-run</code> for a cost estimate, then with your own key;
        import the results file here.
      </p>
    </div>
  );
}
