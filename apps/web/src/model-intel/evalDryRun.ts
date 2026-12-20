import { estimateTask } from "./eta";
import type { EvalTask } from "./evalTypes";
import type { PricingPerMillion } from "./types";

export interface DryRunEstimate {
  readonly tasks: number;
  readonly costUsdP50: number | null;
  readonly costUsdP90: number | null;
  readonly secondsP50: number;
  readonly secondsP90: number;
}

/**
 * Pre-flight cost/time for running tasks against one model, from the
 * same priors as the ETA cards (scene prior for scene/python tasks,
 * patch/explain priors for those kinds). Estimate, labeled as such.
 */
export function dryRunEstimate(
  tasks: readonly EvalTask[],
  pricing: PricingPerMillion,
): DryRunEstimate {
  let costP50 = 0;
  let costP90 = 0;
  let secondsP50 = 0;
  let secondsP90 = 0;
  let priced = true;
  for (const task of tasks) {
    const taskType =
      task.expectKind === "patch" ? "patch" : task.expectKind === "explain" ? "explain" : "scene";
    const estimate = estimateTask({ taskType, pricing, samples: [] });
    secondsP50 += estimate.etaSecondsP50;
    secondsP90 += estimate.etaSecondsP90;
    if (estimate.costUsdP50 === null || estimate.costUsdP90 === null) priced = false;
    else {
      costP50 += estimate.costUsdP50;
      costP90 += estimate.costUsdP90;
    }
  }
  return {
    tasks: tasks.length,
    costUsdP50: priced ? costP50 : null,
    costUsdP90: priced ? costP90 : null,
    secondsP50,
    secondsP90,
  };
}
