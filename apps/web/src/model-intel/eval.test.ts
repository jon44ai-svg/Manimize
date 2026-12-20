import { describe, expect, it } from "vitest";
import { dryRunEstimate } from "./evalDryRun";
import { parseEvalResults } from "./evalResults";
import { EVAL_TASKS, checkEvalAttempt, summarizeEval } from "./evalScoring";
import { EVAL_CATEGORIES, type EvalResultRecord } from "./evalTypes";
import { paretoFrontier, recommendFromEval, seedGuidanceFor } from "./pareto";
import { EMPTY_PRICING } from "./types";

describe("eval suite (110 tasks)", () => {
  it("has 11 categories x 10 tasks with unique ids", () => {
    expect(EVAL_TASKS).toHaveLength(110);
    expect(new Set(EVAL_TASKS.map((task) => task.id)).size).toBe(110);
    for (const category of EVAL_CATEGORIES) {
      expect(EVAL_TASKS.filter((task) => task.category === category)).toHaveLength(10);
    }
    expect(EVAL_TASKS.filter((task) => task.withSceneHistory)).toHaveLength(10);
  });

  it("scores attempts deterministically", () => {
    const task = EVAL_TASKS[0];
    if (task === undefined) throw new Error("suite empty");
    const good = JSON.stringify({
      kind: "scene",
      scene: { parameters: [{ id: "a", kind: "number" }], title: "sin wave" },
    });
    expect(checkEvalAttempt(task, "scene", good)).toEqual([]);
    expect(checkEvalAttempt(task, "explain", good).length).toBeGreaterThan(0);
    expect(checkEvalAttempt(task, null, "prose").length).toBeGreaterThan(0);
  });

  it("dry-run estimate scales with tasks and needs pricing for cost", () => {
    const pricing = { ...EMPTY_PRICING, input: 1, output: 2 };
    const ten = dryRunEstimate(EVAL_TASKS.slice(0, 10), pricing);
    const hundred = dryRunEstimate(EVAL_TASKS, pricing);
    expect(ten.costUsdP50).not.toBeNull();
    expect(hundred.costUsdP50 ?? 0).toBeGreaterThan(ten.costUsdP50 ?? 0);
    expect(dryRunEstimate(EVAL_TASKS, EMPTY_PRICING).costUsdP50).toBeNull();
  });
});

const record = (patch: Partial<EvalResultRecord>): EvalResultRecord => ({
  taskId: "function-plots-01",
  category: "function-plots",
  providerId: "openrouter",
  model: "a/b",
  validFirstTry: true,
  success: true,
  repairs: 0,
  inputTokens: 8_000,
  outputTokens: 2_000,
  costUsd: 0.02,
  wallMs: 10_000,
  detail: "valid",
  at: "2026-12-20T00:00:00Z",
  ...patch,
});

describe("summarize + Pareto + recommend", () => {
  const records = [
    record({ taskId: "t1" }),
    record({ taskId: "t2", validFirstTry: false, repairs: 1, costUsd: 0.04, wallMs: 30_000 }),
    record({
      taskId: "t1",
      model: "cheap/bad",
      success: false,
      validFirstTry: false,
      repairs: 2,
      costUsd: 0.001,
      wallMs: 5_000,
    }),
    record({
      taskId: "t2",
      model: "cheap/bad",
      success: false,
      validFirstTry: false,
      repairs: 2,
      costUsd: 0.001,
      wallMs: 5_000,
    }),
    record({ taskId: "t1", model: "slow/good", costUsd: 0.1, wallMs: 90_000 }),
    record({ taskId: "t2", model: "slow/good", costUsd: 0.1, wallMs: 90_000 }),
  ];

  it("aggregates success/first-try/repairs/cost/time per model", () => {
    const summaries = summarizeEval(records, "all");
    const ab = summaries.find((s) => s.model === "a/b");
    expect(ab?.successRate).toBe(1);
    expect(ab?.firstTryRate).toBe(0.5);
    expect(ab?.meanRepairs).toBe(0.5);
    expect(ab?.meanCostUsd).toBeCloseTo(0.03, 6);
  });

  it("frontier keeps non-dominated models; recommendation explains itself", () => {
    const summaries = summarizeEval(records, "all");
    const frontier = paretoFrontier(summaries).map((s) => s.model);
    expect(frontier).toContain("a/b");
    expect(frontier).toContain("cheap/bad"); // cheapest+fastest despite failures
    expect(frontier).not.toContain("slow/good"); // dominated by a/b
    const recommendation = recommendFromEval(summaries);
    expect(recommendation?.model).toBe("a/b");
    expect(recommendation?.unverified).toBe(false);
    expect(recommendation?.reasoning).toContain("100% success");
    expect(recommendFromEval([])).toBeNull();
  });

  it("seed guidance is labeled unverified", () => {
    expect(seedGuidanceFor("all").guidance).toContain("UNVERIFIED");
    expect(seedGuidanceFor("all").avoidPatterns).toContain("deepseek-v4.1-flash");
  });

  it("parses harness/logs output shapes", () => {
    expect(parseEvalResults([record({})])).toHaveLength(1);
    expect(parseEvalResults({ records: [record({})] })).toHaveLength(1);
    expect(
      parseEvalResults({ format: "manimize.logs", entries: [{ evalRecord: record({}) }] }),
    ).toHaveLength(1);
    expect(parseEvalResults({ eval: { records: [record({})] } })).toHaveLength(1);
    expect(parseEvalResults("junk")).toEqual([]);
  });
});
