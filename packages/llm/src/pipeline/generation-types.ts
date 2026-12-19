import type { Scene } from "@manimize/ir";
import type { PythonSandboxPort } from "@manimize/manim-shim";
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
 * Orchestrator contracts. Decision hooks are a local structural
 * interface (decision/points.ts implements them with fallbacks);
 * every hook may be null — generation then runs prompt-only.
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
  /** Sandbox runner for the python envelope kind; null disables it. */
  readonly pythonSandbox: PythonSandboxPort | null;
  readonly signal: AbortSignal | null;
  /** Per-request timeout; null uses GENERATION_LIMITS.requestTimeoutMs. */
  readonly timeoutMs: number | null;
  readonly onEvent: (event: GenerationEvent) => void;
}

/** Python escape-hatch facts for the chat turn card; null if unused. */
export interface PythonTurnInfo {
  readonly code: string;
  readonly status: "ok" | "error" | "unavailable";
  /** Formatted structured error; null on success. */
  readonly message: string | null;
  readonly durationMs: number | null;
}

export interface GenerationResult {
  readonly kind: EnvelopeKind | "error" | "cancelled";
  /** New/patched/compiled scene for scene+patch+python; null otherwise. */
  readonly scene: Scene | null;
  readonly python: PythonTurnInfo | null;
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
  | {
      readonly type: "python";
      readonly status: "running" | "ok" | "error";
      readonly message: string | null;
      readonly attempt: number;
    }
  | { readonly type: "done"; readonly result: GenerationResult }
  | { readonly type: "error"; readonly code: string; readonly message: string };
