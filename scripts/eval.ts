/**
 * Generation + decision eval CLI.
 *   bun scripts/eval.ts --mock                 deterministic mock gate
 *   MANIMIZE_EVAL_BASE_URL=https://api.openai.com/v1 MANIMIZE_EVAL_MODEL=... \
 *   MANIMIZE_EVAL_API_KEY=... bun scripts/eval.ts [--only pendulum] [--json]
 * Optional: MANIMIZE_EVAL_PROTOCOL=anthropic-messages,
 * MANIMIZE_EVAL_DECISION_BASE_URL/_MODEL/_API_KEY/_PATH for decision cases,
 * MANIMIZE_EVAL_TIMEOUT_MS. Exit 1 on any failure, 2 on bad config.
 * Keys are read from env only and never printed.
 */
import { GENERATION_CASES } from "./eval-cases.js";
import { DECISION_CASES } from "./eval-decision-cases.js";
import { runDecision, runGeneration, type Config, type Result } from "./eval-run.js";
import { startMockServer, type MockServer } from "./mock-llm.js";

function env(name: string): string | null {
  const value = process.env[name];
  return value === undefined || value === "" ? null : value;
}

async function configFromArgs(
  argv: readonly string[],
): Promise<{ config: Config; mock: MockServer | null }> {
  const onlyIndex = argv.indexOf("--only");
  const only = onlyIndex >= 0 ? (argv[onlyIndex + 1] ?? null) : null;
  const timeoutMs = Number(env("MANIMIZE_EVAL_TIMEOUT_MS") ?? "60000");
  let mock: MockServer | null = null;
  let baseUrl = env("MANIMIZE_EVAL_BASE_URL");
  let decisionBase = env("MANIMIZE_EVAL_DECISION_BASE_URL");
  if (argv.includes("--mock")) {
    mock = await startMockServer(0);
    baseUrl = `http://127.0.0.1:${mock.port}/v1`;
    decisionBase = `http://127.0.0.1:${mock.port}`;
  }
  if (baseUrl === null) {
    throw new Error("set MANIMIZE_EVAL_BASE_URL (and _MODEL) or pass --mock; see docs/M2.md");
  }
  const protocol =
    env("MANIMIZE_EVAL_PROTOCOL") === "anthropic-messages" ? "anthropic-messages" : "openai-chat";
  return {
    mock,
    config: {
      provider: {
        baseUrl,
        model: env("MANIMIZE_EVAL_MODEL") ?? "mock-1",
        apiKey: env("MANIMIZE_EVAL_API_KEY"),
        protocol,
      },
      decision:
        decisionBase === null
          ? null
          : {
              baseUrl: decisionBase,
              path: env("MANIMIZE_EVAL_DECISION_PATH") ?? "/v1/systemone",
              model: env("MANIMIZE_EVAL_DECISION_MODEL") ?? "mock-decision",
              apiKey: env("MANIMIZE_EVAL_DECISION_API_KEY"),
            },
      only,
      json: argv.includes("--json"),
      timeoutMs,
    },
  };
}

async function main(): Promise<void> {
  const { config, mock } = await configFromArgs(process.argv.slice(2));
  const matches = (id: string): boolean => config.only === null || id.includes(config.only);
  const results: Result[] = [];
  for (const testCase of GENERATION_CASES.filter((c) => matches(c.id))) {
    results.push(await runGeneration(config, testCase));
  }
  for (const testCase of DECISION_CASES.filter((c) => matches(c.id))) {
    results.push(await runDecision(config, testCase));
  }
  if (mock !== null) await mock.close();
  const failed = results.filter((result) => !result.pass);
  if (config.json) {
    console.log(
      JSON.stringify(
        { results, passed: results.length - failed.length, failed: failed.length },
        null,
        2,
      ),
    );
  } else {
    for (const result of results) {
      console.log(
        `${result.pass ? "PASS" : "FAIL"} ${result.id} (${result.ms}ms) ${result.detail}`,
      );
    }
    console.log(`${results.length - failed.length}/${results.length} passed`);
  }
  if (failed.length > 0) process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
});
