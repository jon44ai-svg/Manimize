import { EVAL_TASKS_A } from "./evalTasksA";
import { EVAL_TASKS_B } from "./evalTasksB";
import { EVAL_TASKS_C } from "./evalTasksC";
import type { EvalCategory, EvalResultRecord, EvalTask, SemanticCheck } from "./evalTypes";

export const EVAL_TASKS: readonly EvalTask[] = [...EVAL_TASKS_A, ...EVAL_TASKS_B, ...EVAL_TASKS_C];

/** Deterministic check of one semantic descriptor against envelope text. */
function checkSemantic(check: SemanticCheck, envelopeText: string): boolean {
  const text = envelopeText.toLowerCase();
  switch (check.type) {
    case "keyword-any":
      return check.values.some((value) => text.includes(value.toLowerCase()));
    case "keyword-all":
      return check.values.every((value) => text.includes(value.toLowerCase()));
    case "has-parameter":
      return text.includes('"parameters"') && text.includes('"kind"');
    case "has-track":
      return text.includes('"tracks"');
    case "python-code":
      return text.includes("python") || text.includes("def ") || text.includes("import ");
    case "multi-diagram":
      return isMultiDiagramArtifact(envelopeText);
  }
}

/** Parse the envelope and count artifact block kinds. */
function isMultiDiagramArtifact(envelopeText: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(envelopeText);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return false;
  const artifact: unknown = Reflect.get(parsed, "artifact");
  if (typeof artifact !== "object" || artifact === null || Array.isArray(artifact)) return false;
  const blocks: unknown = Reflect.get(artifact, "blocks");
  if (!Array.isArray(blocks)) return false;
  let diagrams = 0;
  let texts = 0;
  for (const block of blocks) {
    if (typeof block !== "object" || block === null) continue;
    const kind: unknown = Reflect.get(block, "kind");
    if (kind === "diagram") diagrams += 1;
    if (kind === "text") texts += 1;
  }
  return diagrams >= 2 && texts >= 1;
}

/**
 * Problems with one attempt's output; empty = pass. `kind` is the parsed
 * envelope kind (null when unparseable). Python tasks accept a python
 * envelope or a scene built from python code — kind "python" or "scene".
 */
export function checkEvalAttempt(
  task: EvalTask,
  kind: string | null,
  envelopeText: string,
): readonly string[] {
  const problems: string[] = [];
  const kindOk =
    task.expectKind === "python" ? kind === "python" || kind === "scene" : kind === task.expectKind;
  if (!kindOk) problems.push(`kind ${kind ?? "unparseable"} != ${task.expectKind}`);
  for (const check of task.checks) {
    if (!checkSemantic(check, envelopeText)) problems.push(`check failed: ${check.type}`);
  }
  return problems;
}

export interface ModelEvalSummary {
  readonly providerId: string;
  readonly model: string;
  readonly category: EvalCategory | "all";
  readonly tasks: number;
  readonly successRate: number;
  readonly firstTryRate: number;
  readonly meanRepairs: number;
  readonly meanInputTokens: number | null;
  readonly meanOutputTokens: number | null;
  /** Mean USD per task; null when no record reported cost. */
  readonly meanCostUsd: number | null;
  readonly totalCostUsd: number | null;
  readonly meanWallMs: number;
  readonly p90WallMs: number;
}

function mean(values: readonly number[]): number | null {
  return values.length === 0
    ? null
    : values.reduce((total, value) => total + value, 0) / values.length;
}

function present(values: readonly (number | null)[]): readonly number[] {
  return values.filter((value): value is number => value !== null);
}

export function summarizeEval(
  records: readonly EvalResultRecord[],
  category: EvalCategory | "all",
): readonly ModelEvalSummary[] {
  const scoped = category === "all" ? records : records.filter((r) => r.category === category);
  const byModel = new Map<string, EvalResultRecord[]>();
  for (const record of scoped) {
    const key = `${record.providerId}::${record.model}`;
    byModel.set(key, [...(byModel.get(key) ?? []), record]);
  }
  return [...byModel.values()].map((group) => {
    const first = group[0];
    const walls = group.map((r) => r.wallMs).sort((a, b) => a - b);
    const costs = present(group.map((r) => r.costUsd));
    return {
      providerId: first?.providerId ?? "",
      model: first?.model ?? "",
      category,
      tasks: group.length,
      successRate: group.filter((r) => r.success).length / group.length,
      firstTryRate: group.filter((r) => r.validFirstTry).length / group.length,
      meanRepairs: mean(group.map((r) => r.repairs)) ?? 0,
      meanInputTokens: mean(present(group.map((r) => r.inputTokens))),
      meanOutputTokens: mean(present(group.map((r) => r.outputTokens))),
      meanCostUsd: mean(costs),
      totalCostUsd: costs.length === 0 ? null : costs.reduce((total, c) => total + c, 0),
      meanWallMs: mean(walls) ?? 0,
      p90WallMs: walls[Math.min(walls.length - 1, Math.ceil(0.9 * walls.length) - 1)] ?? 0,
    };
  });
}
