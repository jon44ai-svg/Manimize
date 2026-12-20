import type { Artifact, Scene } from "@manimize/ir";
import type { PythonSandboxPort } from "@manimize/manim-shim";
import type {
  ChatMessage,
  DecisionLogEntry,
  FetchFn,
  LlmPort,
  ProviderConfig,
  TokenUsage,
} from "../types.js";
import type {
  ArtifactBlockOp,
  AutoFix,
  EnvelopeKind,
  ExpressionChecker,
  PatchOp,
  ValidationIssue,
} from "./envelope.js";
import type { ReliabilityStore } from "../reliability.js";
import type { BudgetStop, TurnBudgetCaps } from "./turn-budget.js";
import type { GenerationState } from "./fsm.js";
import type { TemplateCatalogEntry } from "./prompt.js";
import type { DecisionHooks } from "./decision-hook-types.js";

export type {
  DecisionHooks,
  GuardOutcome,
  QualityOutcome,
  RepairTriageOutcome,
  RouteOutcome,
  TemplateHintOutcome,
} from "./decision-hook-types.js";
export { NO_DECISION_HOOKS } from "./decision-hook-types.js";

/**
 * Orchestrator contracts. Decision hooks are a local structural
 * interface (decision/points.ts implements them with fallbacks);
 * every hook may be null — generation then runs prompt-only.
 */

export interface GenerationInput {
  readonly llm: LlmPort;
  readonly provider: ProviderConfig;
  readonly apiKey: string | null;
  readonly fetchFn: FetchFn;
  readonly prompt: string;
  readonly currentScene: Scene | null;
  /**
   * Current artifact (prompt layer 3 + artifact-patch target). Optional
   * for backward compatibility; null/absent = no artifact context.
   */
  readonly currentArtifact?: Artifact | null;
  /** Global custom user prompt (prompt layer 2); null/absent omits it. */
  readonly customUserPrompt?: string | null;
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
  /** Whole-turn budget caps; undefined uses TURN_BUDGET defaults. */
  readonly budget?: TurnBudgetCaps;
  /**
   * Learned-reliability store to record this turn's outcome in;
   * undefined uses the shared localStorage-backed store, null disables.
   */
  readonly reliabilityStore?: ReliabilityStore | null;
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
  /**
   * New/patched/compiled scene for scene+patch+python; first diagram
   * scene for artifact+artifact-patch; null otherwise.
   */
  readonly scene: Scene | null;
  /** Created/patched artifact for artifact kinds; null otherwise. */
  readonly artifact: Artifact | null;
  /** Applied artifact-patch ops; null for other kinds. */
  readonly artifactOps: readonly ArtifactBlockOp[] | null;
  readonly python: PythonTurnInfo | null;
  /** explain/clarify text, patch note, or error/cancel message. */
  readonly text: string | null;
  readonly ops: readonly PatchOp[] | null;
  readonly usage: TokenUsage;
  /** LLM calls made (initial + repairs). */
  readonly attempts: number;
  readonly rawLastOutput: string | null;
  readonly issues: readonly ValidationIssue[];
  /** Deterministic pre-repairs applied across attempts (salvage/auto-fix). */
  readonly autoFixes: readonly AutoFix[];
  /** Set when the turn stopped on budget/non-convergence, else null. */
  readonly budgetStop: BudgetStop | null;
  /** Inference provider that served the last attempt (OpenRouter), else null. */
  readonly servedBy?: string | null;
  readonly state: GenerationState;
}

export type GenerationEvent =
  | { readonly type: "status"; readonly state: GenerationState }
  | { readonly type: "delta"; readonly text: string; readonly attempt: number }
  | { readonly type: "partial-scene"; readonly scene: Scene; readonly attempt: number }
  | { readonly type: "decision"; readonly entry: DecisionLogEntry }
  | { readonly type: "usage"; readonly usage: TokenUsage; readonly attempt: number }
  | { readonly type: "auto-fix"; readonly fixes: readonly AutoFix[]; readonly attempt: number }
  | { readonly type: "budget-stop"; readonly stop: BudgetStop }
  | {
      readonly type: "python";
      readonly status: "running" | "ok" | "error";
      readonly message: string | null;
      readonly attempt: number;
    }
  | { readonly type: "done"; readonly result: GenerationResult }
  | { readonly type: "error"; readonly code: string; readonly message: string };
