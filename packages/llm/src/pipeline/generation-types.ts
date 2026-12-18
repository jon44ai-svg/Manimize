import type { Scene } from "@manimize/ir";
import type {
  ChatMessage,
  DecisionLogEntry,
  FetchFn,
  LlmPort,
  ProviderConfig,
  TokenUsage,
} from "../types.js";
import type { EnvelopeKind, ExpressionChecker, PatchOp, ValidationIssue } from "./envelope.js";
import type { GenerationState } from "./fsm.js";
import type { RouteIntent, TemplateCatalogEntry } from "./prompt.js";

/**
 * Orchestrator contracts. Decision hooks are a local structural interface:
 * stream B (decision/points.ts) implements them over DecisionPort with
 * heuristic fallbacks; the coordinator wires the two together. Every hook
 * may be null, and the whole hooks object may be null — generation then
 * runs prompt-only with no guard/route/quality decisions.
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

export interface GenerationInput {
  readonly llm: LlmPort;
  readonly provider: ProviderConfig;
  readonly apiKey: string | null;
  readonly fetchFn: FetchFn;
  readonly prompt: string;
  readonly currentScene: Scene | null;
  readonly sliderValues: Readonly<Record<string, number>> | null;
  readonly templateHint: string | null;
  readonly templateCatalog: readonly TemplateCatalogEntry[];
  readonly history: readonly ChatMessage[];
  readonly decisionHooks: DecisionHooks | null;
  readonly expressionChecker: ExpressionChecker | null;
  readonly signal: AbortSignal | null;
  /** Per-request timeout; null uses GENERATION_LIMITS.requestTimeoutMs. */
  readonly timeoutMs: number | null;
  readonly onEvent: (event: GenerationEvent) => void;
}

export interface GenerationResult {
  readonly kind: EnvelopeKind | "error" | "cancelled";
  /** New/patched scene for scene+patch kinds; null otherwise. */
  readonly scene: Scene | null;
  /** explain/clarify text, patch note, or error/cancel message. */
  readonly text: string | null;
  readonly ops: readonly PatchOp[] | null;
  readonly usage: TokenUsage;
  /** LLM calls made (initial + repairs). */
  readonly attempts: number;
  readonly rawLastOutput: string | null;
  readonly issues: readonly ValidationIssue[];
  readonly state: GenerationState;
}

export type GenerationEvent =
  | { readonly type: "status"; readonly state: GenerationState }
  | { readonly type: "delta"; readonly text: string; readonly attempt: number }
  | { readonly type: "partial-scene"; readonly scene: Scene; readonly attempt: number }
  | { readonly type: "decision"; readonly entry: DecisionLogEntry }
  | { readonly type: "usage"; readonly usage: TokenUsage; readonly attempt: number }
  | { readonly type: "done"; readonly result: GenerationResult }
  | { readonly type: "error"; readonly code: string; readonly message: string };
