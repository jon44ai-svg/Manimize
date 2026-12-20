/**
 * Eval100 output shaping: manimize.logs-compatible envelope (entries
 * carry evalRecord) + eval summary, importable by the tradeoff view
 * and the logs import/export stream.
 */
import { summarizeEval } from "../apps/web/src/model-intel/evalScoring.js";
import type { EvalResultRecord } from "../apps/web/src/model-intel/evalTypes.js";
import { paretoFrontier, recommendFromEval } from "../apps/web/src/model-intel/pareto.js";

export interface Eval100Output {
  readonly format: "manimize.logs";
  readonly version: 1;
  readonly exportedAt: string;
  readonly entries: readonly {
    readonly id: string;
    readonly at: string;
    readonly kind: "eval-result";
    readonly providerId: string;
    readonly model: string;
    readonly summary: string;
    readonly evalRecord: EvalResultRecord;
  }[];
  readonly eval: {
    readonly records: readonly EvalResultRecord[];
    readonly summaries: ReturnType<typeof summarizeEval>;
    readonly paretoFrontier: ReturnType<typeof paretoFrontier>;
    readonly recommendation: ReturnType<typeof recommendFromEval>;
  };
}

export function buildEval100Output(
  records: readonly EvalResultRecord[],
  exportedAt: string,
): Eval100Output {
  const summaries = summarizeEval(records, "all");
  return {
    format: "manimize.logs",
    version: 1,
    exportedAt,
    entries: records.map((record) => ({
      id: `eval100:${record.providerId}:${record.model}:${record.taskId}`,
      at: record.at,
      kind: "eval-result" as const,
      providerId: record.providerId,
      model: record.model,
      summary:
        `${record.taskId} ${record.success ? "pass" : "fail"}` +
        `${record.validFirstTry ? " first-try" : ` repairs=${record.repairs}`}`,
      evalRecord: record,
    })),
    eval: {
      records,
      summaries,
      paretoFrontier: paretoFrontier(summaries),
      recommendation: recommendFromEval(summaries),
    },
  };
}
