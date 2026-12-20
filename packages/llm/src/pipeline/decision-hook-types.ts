import type { Scene } from "@manimize/ir";
import type { DecisionLogEntry } from "../types.js";
import type { ValidationIssue } from "./envelope.js";
import type { RouteIntent } from "./prompt.js";

/**
 * Decision-hook contracts for the orchestrator. decision/points.ts
 * implements them with fallbacks; every hook may be null — generation
 * then runs prompt-only.
 */

export interface GuardOutcome {
  readonly allowed: boolean;
  readonly reason: string | null;
  readonly log: DecisionLogEntry | null;
}

export interface RouteOutcome {
  readonly intent: RouteIntent;
  readonly log: DecisionLogEntry | null;
}

export interface TemplateHintOutcome {
  readonly templateId: string | null;
  readonly log: DecisionLogEntry | null;
}

export interface RepairTriageOutcome {
  /** repair: feed issues back. regenerate: restart from the original turn. */
  readonly action: "repair" | "regenerate" | "give-up";
  readonly log: DecisionLogEntry | null;
}

export interface QualityOutcome {
  /** Normalized 0..1; below DECISION_THRESHOLDS.qualityAutoRepairBelow repairs once. */
  readonly score: number;
  readonly feedback: string | null;
  readonly log: DecisionLogEntry | null;
}

export interface DecisionHooks {
  readonly guard:
    | ((input: { readonly prompt: string; readonly signal: AbortSignal }) => Promise<GuardOutcome>)
    | null;
  readonly route:
    | ((input: {
        readonly prompt: string;
        readonly hasScene: boolean;
        readonly signal: AbortSignal;
      }) => Promise<RouteOutcome>)
    | null;
  readonly templateHint:
    | ((input: {
        readonly prompt: string;
        readonly signal: AbortSignal;
      }) => Promise<TemplateHintOutcome>)
    | null;
  readonly repairTriage:
    | ((input: {
        readonly issues: readonly ValidationIssue[];
        readonly attempt: number;
        readonly signal: AbortSignal;
      }) => Promise<RepairTriageOutcome>)
    | null;
  readonly quality:
    | ((input: {
        readonly scene: Scene;
        readonly prompt: string;
        readonly signal: AbortSignal;
      }) => Promise<QualityOutcome>)
    | null;
}

export const NO_DECISION_HOOKS: DecisionHooks = {
  guard: null,
  route: null,
  templateHint: null,
  repairTriage: null,
  quality: null,
};
