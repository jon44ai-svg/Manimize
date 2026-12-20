/**
 * Model intelligence public surface (wave2 stream F).
 * Coordinator wiring points (docs/MODEL-INTELLIGENCE.md):
 * - buildOpenRouterRouting(loadRoutingSettings()) -> merge as `provider`
 *   into the OpenRouter chat/responses request body in packages/llm.
 * - recordTurnStats({...}) once per completed turn.
 */
export { buildModelRows, filterModelRows, sortModelRows, MODEL_SORTS } from "./catalog";
export type { ModelRow, ModelSort } from "./catalog";
export { TASK_TYPES, TASK_TYPE_LABELS } from "./config";
export type { TaskType } from "./config";
export { estimateTask } from "./eta";
export type { TaskEstimate } from "./eta";
export { dryRunEstimate } from "./evalDryRun";
export { EVAL_TASKS, checkEvalAttempt, summarizeEval } from "./evalScoring";
export { parseEvalResults } from "./evalResults";
export type { EvalCategory, EvalResultRecord, EvalTask } from "./evalTypes";
export { isFavorite, loadFavorites, pinFavoritesFirst, toggleFavorite } from "./favorites";
export { loadLocalStats, localSpeed, recordTurnStats } from "./localStats";
export type { LocalStatsStore } from "./localStats";
export { fetchOpenRouterCatalog, fetchUpstreamEndpoints } from "./openRouterApi";
export { observedFailureWarning, paretoFrontier, recommendFromEval } from "./pareto";
export {
  buildOpenRouterRouting,
  isOpenRouterProvider,
  loadRoutingSettings,
  DEFAULT_ROUTING_SETTINGS,
} from "./routing";
export type { OpenRouterProviderPayload, OpenRouterRoutingSettings } from "./routing";
export type {
  CatalogModel,
  ModelRef,
  PricingPerMillion,
  TurnStatsRecord,
  UpstreamEndpoint,
} from "./types";
export { useModelIntel } from "./useModelIntel";
export type { ModelIntel } from "./useModelIntel";
