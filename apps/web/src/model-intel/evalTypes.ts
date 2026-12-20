/**
 * Eval suite shapes (110 tasks; data in evalTasksA/B/C.ts, scoring in
 * evalScoring.ts, harness in scripts/eval100.ts). Expectations are
 * semantic descriptors, checked deterministically against the returned
 * envelope text — no LLM judge, no fabricated results.
 */

export const EVAL_CATEGORIES = [
  "function-plots",
  "calculus",
  "linear-algebra",
  "physics",
  "probability",
  "cs-algorithms",
  "paper-concepts",
  "patch-edits",
  "explain",
  "python-shim",
  "artifacts",
] as const;
export type EvalCategory = (typeof EVAL_CATEGORIES)[number];

type EvalExpectKind = "scene" | "patch" | "explain" | "python" | "artifact" | "artifact-patch";

/** Deterministic semantic check over the envelope JSON text. */
export type SemanticCheck =
  | { readonly type: "keyword-any"; readonly values: readonly string[] }
  | { readonly type: "keyword-all"; readonly values: readonly string[] }
  | { readonly type: "has-parameter" }
  | { readonly type: "has-track" }
  | { readonly type: "python-code" }
  /** Artifact envelope with >= 2 diagram blocks and >= 1 text block. */
  | { readonly type: "multi-diagram" };

export interface EvalTask {
  readonly id: string;
  readonly category: EvalCategory;
  readonly prompt: string;
  readonly expectKind: EvalExpectKind;
  readonly checks: readonly SemanticCheck[];
  /** Patch tasks send a prior scene in history. */
  readonly withSceneHistory: boolean;
}

/** One executed task against one model (harness output record). */
export interface EvalResultRecord {
  readonly taskId: string;
  readonly category: EvalCategory;
  readonly providerId: string;
  readonly model: string;
  readonly validFirstTry: boolean;
  readonly success: boolean;
  readonly repairs: number;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly wallMs: number;
  readonly detail: string;
  readonly at: string;
}

export type EvalTaskRow = readonly [
  prompt: string,
  expectKind: EvalExpectKind,
  keywords: readonly string[],
];

export function tasksFromRows(
  category: EvalCategory,
  rows: readonly EvalTaskRow[],
): readonly EvalTask[] {
  return rows.map(([prompt, expectKind, keywords], index) => ({
    id: `${category}-${String(index + 1).padStart(2, "0")}`,
    category,
    prompt,
    expectKind,
    checks: [
      { type: "keyword-any", values: keywords },
      ...(expectKind === "scene" ? [{ type: "has-parameter" } as const] : []),
      ...(expectKind === "python" ? [{ type: "python-code" } as const] : []),
      ...(expectKind === "artifact" ? [{ type: "multi-diagram" } as const] : []),
    ],
    withSceneHistory: category === "patch-edits",
  }));
}
