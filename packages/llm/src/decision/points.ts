/**
 * The five Jev decision points. Each takes the decision call plumbing
 * (`DecisionCall`; port/provider may be null when unconfigured) plus its
 * context, and returns `{ decision, log }`. None of them throws:
 * unconfigured provider, timeout, provider error, low confidence, and
 * unusable answers all resolve to the deterministic fallbacks in
 * fallbacks.ts, logged with source "fallback".
 */
export { rankTemplates, routeIntent } from "./points-routing.js";
export { guardInjection, qualityGate, triageRepair } from "./points-gates.js";
export type {
  InjectionDecision,
  QualityDecision,
  RepairAction,
  RepairContext,
  TemplateRanking,
} from "./points-shared.js";
export type { DecisionCall, DecisionOutcome } from "./run.js";
export type { Intent, TemplateCandidate } from "./fallbacks.js";
