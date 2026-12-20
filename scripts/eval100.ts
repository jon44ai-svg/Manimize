/**
 * 100-task model eval (docs/MODEL-INTELLIGENCE.md). Jo runs this with
 * their own key; nothing here fabricates results.
 *
 *   bun scripts/eval100.ts --mock                    harness smoke (CI)
 *   bun scripts/eval100.ts --dry-run                 cost/time estimate only
 *   MANIMIZE_EVAL_BASE_URL=https://openrouter.ai/api/v1 \
 *   MANIMIZE_EVAL_MODEL=<model> MANIMIZE_EVAL_API_KEY=... \
 *   bun scripts/eval100.ts --budget 2.00 --out eval100-results.json
 *
 * Flags: --category <name> --limit <n> --provider-id <label>
 *        --budget <usd> (hard cap, checked before each task)
 *        --out <file> (resumable: existing records for this
 *        provider+model are kept and their tasks skipped)
 * Optional pricing for dry-run/budget when the provider reports no
 * cost: MANIMIZE_EVAL_INPUT_PRICE_PER_M / _OUTPUT_PRICE_PER_M (USD/1M);
 * OpenRouter pricing is fetched from its public catalog.
 * Exit: 0 completed, 2 bad config, 3 budget cap stopped the run.
 * Keys are read from env only and never printed or written to output.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dryRunEstimate } from "../apps/web/src/model-intel/evalDryRun.js";
import { parseEvalResults } from "../apps/web/src/model-intel/evalResults.js";
import type { EvalResultRecord } from "../apps/web/src/model-intel/evalTypes.js";
import { configFromArgs, pricingFor } from "./eval100-config.js";
import { buildEval100Output } from "./eval100-output.js";
import { runTask } from "./eval100-run.js";

function loadExisting(outPath: string): readonly EvalResultRecord[] {
  if (!existsSync(outPath)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(outPath, "utf8"));
    return parseEvalResults(parsed);
  } catch {
    return [];
  }
}

async function main(): Promise<void> {
  const config = await configFromArgs(process.argv.slice(2));
  const pricing = await pricingFor(config);
  const estimate = dryRunEstimate(config.tasks, pricing);
  console.log(
    `eval100: ${estimate.tasks} tasks, model ${config.provider.model}, ` +
      `estimate ${estimate.costUsdP50 === null ? "cost unknown (no pricing)" : `$${estimate.costUsdP50.toFixed(3)}–$${(estimate.costUsdP90 ?? 0).toFixed(3)}`}, ` +
      `${Math.round(estimate.secondsP50)}–${Math.round(estimate.secondsP90)}s (prior-based estimate)`,
  );
  if (config.dryRun) {
    if (config.mock !== null) await config.mock.close();
    return;
  }
  if (
    config.budgetUsd !== null &&
    estimate.costUsdP90 !== null &&
    estimate.costUsdP90 > config.budgetUsd
  ) {
    console.log(
      `warning: p90 estimate exceeds budget $${config.budgetUsd}; cap enforced per task.`,
    );
  }
  const existing = loadExisting(config.outPath).filter(
    (record) => record.providerId === config.providerId && record.model === config.provider.model,
  );
  const done = new Set(existing.map((record) => record.taskId));
  const records: EvalResultRecord[] = [...existing];
  let spent = records.reduce((total, record) => total + (record.costUsd ?? 0), 0);
  let budgetStopped = false;
  for (const task of config.tasks) {
    if (done.has(task.id)) continue;
    if (config.budgetUsd !== null && spent >= config.budgetUsd) {
      budgetStopped = true;
      break;
    }
    const record = await runTask(config, task);
    records.push(record);
    spent += record.costUsd ?? 0;
    writeFileSync(
      config.outPath,
      JSON.stringify(buildEval100Output(records, new Date().toISOString()), null, 2),
    );
    console.log(
      `${record.success ? "PASS" : "FAIL"} ${record.taskId} repairs=${record.repairs} ` +
        `${record.wallMs}ms cost=${record.costUsd === null ? "unreported" : `$${record.costUsd.toFixed(4)}`}`,
    );
  }
  if (config.mock !== null) await config.mock.close();
  const passed = records.filter((record) => record.success).length;
  console.log(
    `${passed}/${records.length} passed; spent $${spent.toFixed(4)} (provider-reported); ` +
      `results in ${config.outPath} (import into Settings → tradeoff view)`,
  );
  if (budgetStopped) {
    console.log("budget cap reached — rerun with a higher --budget to resume.");
    process.exit(3);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
});
