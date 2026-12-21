import { EVAL_TASKS } from "../apps/web/src/model-intel/evalScoring.js";
import type { EvalTask } from "../apps/web/src/model-intel/evalTypes.js";
import { fetchOpenRouterCatalog } from "../apps/web/src/model-intel/openRouterApi.js";
import { EMPTY_PRICING, type PricingPerMillion } from "../apps/web/src/model-intel/types.js";
import type { EvalProvider } from "./eval-provider.js";
import { WAVE4_TASKS } from "./eval-wave4-tasks.js";
import { startMockServer, type MockServer } from "./mock-llm.js";

/** Eval100 CLI config + pricing resolution (env-only keys). */

function env(name: string): string | null {
  const value = process.env[name];
  return value === undefined || value === "" ? null : value;
}

function flag(argv: readonly string[], name: string): string | null {
  const index = argv.indexOf(name);
  return index >= 0 ? (argv[index + 1] ?? null) : null;
}

export interface RunConfig {
  readonly provider: EvalProvider;
  readonly providerId: string;
  readonly tasks: readonly EvalTask[];
  readonly budgetUsd: number | null;
  readonly outPath: string;
  readonly timeoutMs: number;
  readonly dryRun: boolean;
  readonly mock: MockServer | null;
}

export async function configFromArgs(argv: readonly string[]): Promise<RunConfig> {
  let mock: MockServer | null = null;
  let baseUrl = env("MANIMIZE_EVAL_BASE_URL");
  if (argv.includes("--mock")) {
    mock = await startMockServer(0);
    baseUrl = `http://127.0.0.1:${mock.port}/v1`;
  }
  if (baseUrl === null) {
    throw new Error("set MANIMIZE_EVAL_BASE_URL/_MODEL/_API_KEY or pass --mock/--dry-run");
  }
  const category = flag(argv, "--category");
  const limit = Number(flag(argv, "--limit") ?? "0");
  const allTasks = [...EVAL_TASKS, ...WAVE4_TASKS];
  let tasks = category === null ? allTasks : allTasks.filter((t) => t.category === category);
  if (tasks.length === 0) throw new Error(`no eval tasks for category ${category ?? ""}`);
  if (limit > 0) tasks = tasks.slice(0, limit);
  const budgetRaw = flag(argv, "--budget");
  return {
    mock,
    provider: {
      baseUrl,
      model: env("MANIMIZE_EVAL_MODEL") ?? "mock-1",
      apiKey: env("MANIMIZE_EVAL_API_KEY"),
      protocol:
        env("MANIMIZE_EVAL_PROTOCOL") === "anthropic-messages"
          ? "anthropic-messages"
          : "openai-chat",
    },
    providerId: flag(argv, "--provider-id") ?? env("MANIMIZE_EVAL_PROVIDER_ID") ?? "eval",
    tasks,
    budgetUsd: budgetRaw === null ? null : Number(budgetRaw),
    outPath: flag(argv, "--out") ?? "eval100-results.json",
    timeoutMs: Number(env("MANIMIZE_EVAL_TIMEOUT_MS") ?? "120000"),
    dryRun: argv.includes("--dry-run"),
  };
}

export async function pricingFor(config: RunConfig): Promise<PricingPerMillion> {
  const input = Number(env("MANIMIZE_EVAL_INPUT_PRICE_PER_M") ?? "NaN");
  const output = Number(env("MANIMIZE_EVAL_OUTPUT_PRICE_PER_M") ?? "NaN");
  if (Number.isFinite(input) && Number.isFinite(output)) {
    return { ...EMPTY_PRICING, input, output };
  }
  if (config.provider.baseUrl.includes("openrouter.ai")) {
    try {
      const catalog = await fetchOpenRouterCatalog(
        (input2, init) => fetch(input2, init),
        config.provider.apiKey,
      );
      return catalog.find((model) => model.id === config.provider.model)?.pricing ?? EMPTY_PRICING;
    } catch {
      return EMPTY_PRICING;
    }
  }
  return EMPTY_PRICING;
}
