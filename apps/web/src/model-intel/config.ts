/** Model-intelligence tunables (config, not magic literals in logic). */

export const FAVORITES_STORAGE_KEY = "manimize.modelIntel.favorites.v1";
export const ROUTING_STORAGE_KEY = "manimize.modelIntel.openRouterRouting.v1";
export const LOCAL_STATS_STORAGE_KEY = "manimize.modelIntel.localStats.v1";
export const EVAL_RESULTS_STORAGE_KEY = "manimize.modelIntel.evalResults.v1";

export const OPENROUTER_API_BASE = "https://openrouter.ai/api/v1";
export const OPENROUTER_PROVIDER_ID = "openrouter";
export const OPENROUTER_HOST = "openrouter.ai";
export const CATALOG_FETCH_TIMEOUT_MS = 30_000;
/** Catalog is large; the browser renders at most this many cards. */
export const BROWSER_CARD_LIMIT = 60;
/** Rolling local samples kept per provider+model+task-type bucket. */
export const LOCAL_STATS_SAMPLE_CAP = 40;
/** Pseudo-count weight of the seeded prior vs one observed turn. */
export const PRIOR_WEIGHT = 4;
export const TOKENS_PER_MILLION = 1_000_000;
export const MS_PER_SECOND = 1_000;

export const TASK_TYPES = ["scene", "patch", "explain", "python", "repair"] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_TYPE_LABELS: Readonly<Record<TaskType, string>> = {
  scene: "New scene",
  patch: "Patch edit",
  explain: "Explain",
  python: "Python shim",
  repair: "Repair",
};

export interface TaskPrior {
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** Typical attempts including repairs (1 = first-try). */
  readonly attempts: number;
  readonly wallSeconds: number;
}

/**
 * Seeded priors from observed Manimize turns (2026-12-19/20): a scene
 * attempt carries ~7–9k input tokens; repairs re-send context and are
 * the costly tail (DeepSeek-v4.1-flash burned 4 attempts / ~100s /
 * 28–34k input tokens on one turn). These are starting points only —
 * recorded local stats update them (see eta.ts); UI labels them estimates.
 */
export const TASK_PRIORS: Readonly<Record<TaskType, TaskPrior>> = {
  scene: { inputTokens: 8_000, outputTokens: 2_500, attempts: 1.4, wallSeconds: 25 },
  patch: { inputTokens: 6_000, outputTokens: 900, attempts: 1.2, wallSeconds: 12 },
  explain: { inputTokens: 3_500, outputTokens: 700, attempts: 1.05, wallSeconds: 8 },
  python: { inputTokens: 7_000, outputTokens: 1_800, attempts: 1.5, wallSeconds: 30 },
  repair: { inputTokens: 9_000, outputTokens: 2_200, attempts: 2.2, wallSeconds: 45 },
};

/** p90/p50 spread assumed before enough local samples exist. */
export const PRIOR_P90_FACTOR = 2.2;
export const PRIOR_COST_P90_FACTOR = 1.9;
